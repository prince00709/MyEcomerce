<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\CategoryTranslation;
use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\GroupProductSlotItem;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\ProductTranslation;
use App\Models\Upload;
use App\Models\User;
use App\Models\WholesalePrice;
use App\Services\GroupProductService;
use App\Services\HomepageService;
use App\Services\PricingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class DemoWholesaleAndGroupProductsSeeder extends Seeder
{
    public function run(): void
    {
        $adminId = (int) (User::where('user_type', 'admin')->orderBy('id')->value('id') ?: 1);

        // 1. Ensure demo directory & generate crisp studio PNG artwork (only if missing)
        $imageSpecs = [
            'ws-gan-charger.png' => [
                'title' => '100W GaN Charger',
                'subtitle' => 'PROSTUDIO · BULK PACK',
                'badge' => 'WHOLESALE',
                'bg1' => [243, 246, 250],
                'bg2' => [223, 232, 243],
                'accent' => [30, 64, 175],
                'icon' => 'charger',
            ],
            'ws-anc-headset.png' => [
                'title' => 'AcousticPro ANC',
                'subtitle' => 'WIRELESS · B2B CARTON',
                'badge' => 'WHOLESALE',
                'bg1' => [244, 244, 247],
                'bg2' => [226, 227, 235],
                'accent' => [24, 24, 34],
                'icon' => 'headset',
            ],
            'ws-cotton-tshirt.png' => [
                'title' => 'AeroKnit Crewneck',
                'subtitle' => 'HEAVY COTTON · PACK',
                'badge' => 'WHOLESALE',
                'bg1' => [247, 245, 242],
                'bg2' => [232, 227, 220],
                'accent' => [38, 56, 89],
                'icon' => 'tshirt',
            ],
            'ws-thermal-tumbler.png' => [
                'title' => 'Nordic Tumbler 600ml',
                'subtitle' => 'INSULATED · CORPORATE',
                'badge' => 'WHOLESALE',
                'bg1' => [242, 247, 244],
                'bg2' => [220, 234, 226],
                'accent' => [45, 106, 79],
                'icon' => 'tumbler',
            ],
            'ws-smart-led-lamp.png' => [
                'title' => 'SmartLED Desk Lamp',
                'subtitle' => 'WIRELESS QI · LOT',
                'badge' => 'WHOLESALE',
                'bg1' => [250, 247, 241],
                'bg2' => [239, 230, 214],
                'accent' => [180, 83, 9],
                'icon' => 'lamp',
            ],
            'ws-nvme-ssd.png' => [
                'title' => 'UltraSpeed 1TB SSD',
                'subtitle' => 'NVME USB-C · BULK',
                'badge' => 'WHOLESALE',
                'bg1' => [240, 244, 248],
                'bg2' => [217, 226, 236],
                'accent' => [15, 118, 110],
                'icon' => 'ssd',
            ],
            'bundle-creator-desk.png' => [
                'title' => 'Creator Desk Pro',
                'subtitle' => '3-SLOT CURATED BUNDLE',
                'badge' => 'BUNDLE DEAL',
                'bg1' => [243, 241, 250],
                'bg2' => [224, 218, 243],
                'accent' => [91, 33, 182],
                'icon' => 'bundle_desk',
            ],
            'bundle-smart-home.png' => [
                'title' => 'Smart Home Kit',
                'subtitle' => 'LIVING & DRINKWARE · 18% OFF',
                'badge' => 'BUNDLE DEAL',
                'bg1' => [241, 248, 245],
                'bg2' => [216, 236, 227],
                'accent' => [6, 95, 70],
                'icon' => 'bundle_home',
            ],
            'bundle-buy3-get1.png' => [
                'title' => 'Buy 3 Get 1 Free',
                'subtitle' => 'ESSENTIALS PACK + GIFT',
                'badge' => 'BUY 3 GET 1',
                'bg1' => [254, 245, 242],
                'bg2' => [248, 224, 215],
                'accent' => [194, 65, 12],
                'icon' => 'bundle_b3g1',
            ],
            'bundle-b2b-office.png' => [
                'title' => 'B2B Office Starter',
                'subtitle' => 'FIXED-PRICE PACK · $199',
                'badge' => 'FIXED PACK',
                'bg1' => [241, 245, 249],
                'bg2' => [218, 228, 240],
                'accent' => [15, 23, 42],
                'icon' => 'bundle_office',
            ],
        ];

        $uploads = [];
        foreach ($imageSpecs as $filename => $spec) {
            $uploads[$filename] = $this->ensureDemoUpload($filename, $spec, $adminId);
        }

        // 2. Demo categories ONLY (Correction #13: never set discounts on real categories)
        $wholesaleCategory = $this->upsertDemoCategory([
            'slug' => 'demo-wholesale-deals',
            'name' => 'Demo Wholesale Deals',
            'discount' => 8.00,
            'discount_type' => 'percent',
            'wholesale_discount' => 4.00,
            'wholesale_discount_type' => 'percent',
            'apply_to_subcategories' => 1,
            'apply_to_seller_products' => 0,
            'order_level' => 10,
            'banner' => (string) $uploads['ws-gan-charger.png']->id,
        ]);

        $bundleCategory = $this->upsertDemoCategory([
            'slug' => 'demo-bundle-deals',
            'name' => 'Demo Bundle Deals',
            'discount' => 0.00,
            'discount_type' => 'percent',
            'wholesale_discount' => 0.00,
            'wholesale_discount_type' => 'percent',
            'apply_to_subcategories' => 1,
            'apply_to_seller_products' => 0,
            'order_level' => 10,
            'banner' => (string) $uploads['bundle-creator-desk.png']->id,
        ]);

        // 3. 6 Demo Wholesale Products (idempotent by slug, variant stocks preserved)
        $wholesaleSpecs = [
            [
                'slug' => 'demo-ws-usb-c-gan-charger',
                'name' => 'ProStudio USB-C GaN 100W Charger (Bulk Pack)',
                'description' => '<p>High-efficiency 100W 3-port GaN wall charger engineered for commercial resellers and studio deployments. Includes braided 2m USB-C PD cable.</p>',
                'unit_price' => 68.00,
                'purchase_price' => 36.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-gan-charger.png']->id,
                'variants' => [
                    ['variant' => 'White', 'sku' => 'DEMO-GAN100-WHT', 'price' => 68.00, 'qty' => 300],
                    ['variant' => 'Matte Black', 'sku' => 'DEMO-GAN100-BLK', 'price' => 68.00, 'qty' => 300],
                ],
                'tiers' => [
                    ['min_qty' => 10, 'max_qty' => 49, 'price' => 58.00],
                    ['min_qty' => 50, 'max_qty' => 199, 'price' => 52.00],
                    ['min_qty' => 200, 'max_qty' => null, 'price' => 46.00],
                ],
            ],
            [
                'slug' => 'demo-ws-anc-headset',
                'name' => 'AcousticPro Wireless ANC Headset (B2B Carton)',
                'description' => '<p>Hybrid active noise-cancelling over-ear wireless headset with 45-hour battery life and multipoint Bluetooth 5.3 for corporate & retail buyers.</p>',
                'unit_price' => 180.00,
                'purchase_price' => 98.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-anc-headset.png']->id,
                'variants' => [
                    ['variant' => 'Obsidian', 'sku' => 'DEMO-ANC-OBS', 'price' => 180.00, 'qty' => 220],
                    ['variant' => 'Silver', 'sku' => 'DEMO-ANC-SLV', 'price' => 180.00, 'qty' => 220],
                ],
                'tiers' => [
                    ['min_qty' => 5, 'max_qty' => 19, 'price' => 155.00],
                    ['min_qty' => 20, 'max_qty' => 99, 'price' => 138.00],
                    ['min_qty' => 100, 'max_qty' => null, 'price' => 125.00],
                ],
            ],
            [
                'slug' => 'demo-ws-cotton-tshirt',
                'name' => 'AeroKnit Cotton Crewneck T-Shirt (Wholesale Pack)',
                'description' => '<p>240 GSM combed ring-spun organic cotton crewneck tee pre-shrunk for private-label and team apparel orders.</p>',
                'unit_price' => 28.00,
                'purchase_price' => 11.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-cotton-tshirt.png']->id,
                'variants' => [
                    ['variant' => 'Black-M', 'sku' => 'DEMO-TEE-BLK-M', 'price' => 28.00, 'qty' => 400],
                    ['variant' => 'Black-L', 'sku' => 'DEMO-TEE-BLK-L', 'price' => 28.00, 'qty' => 400],
                    ['variant' => 'Navy-M', 'sku' => 'DEMO-TEE-NVY-M', 'price' => 28.00, 'qty' => 400],
                    ['variant' => 'Navy-L', 'sku' => 'DEMO-TEE-NVY-L', 'price' => 28.00, 'qty' => 400],
                ],
                'tiers' => [
                    ['min_qty' => 20, 'max_qty' => 49, 'price' => 22.00],
                    ['min_qty' => 50, 'max_qty' => 149, 'price' => 18.00],
                    ['min_qty' => 150, 'max_qty' => null, 'price' => 15.00],
                ],
            ],
            [
                'slug' => 'demo-ws-thermal-tumbler',
                'name' => 'Nordic Thermal Insulated Tumbler 600ml (Corporate Bulk)',
                'description' => '<p>Double-wall vacuum insulated 304 stainless steel 600ml tumbler keeping beverages cold 24h or hot 12h. Laser-engrave ready.</p>',
                'unit_price' => 34.00,
                'purchase_price' => 14.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-thermal-tumbler.png']->id,
                'variants' => [
                    ['variant' => 'Sage', 'sku' => 'DEMO-TUMB-SAG', 'price' => 34.00, 'qty' => 350],
                    ['variant' => 'Charcoal', 'sku' => 'DEMO-TUMB-CHR', 'price' => 34.00, 'qty' => 350],
                    ['variant' => 'Cream', 'sku' => 'DEMO-TUMB-CRM', 'price' => 34.00, 'qty' => 350],
                ],
                'tiers' => [
                    ['min_qty' => 25, 'max_qty' => 99, 'price' => 27.00],
                    ['min_qty' => 100, 'max_qty' => 499, 'price' => 23.00],
                    ['min_qty' => 500, 'max_qty' => null, 'price' => 19.00],
                ],
            ],
            [
                'slug' => 'demo-ws-smart-led-lamp',
                'name' => 'SmartLED Desk Lamp with Wireless Charging (Reseller Lot)',
                'description' => '<p>CRI 95+ stepless dimming architectural aluminum desk lamp with built-in 15W Qi wireless charging base.</p>',
                'unit_price' => 75.00,
                'purchase_price' => 38.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-smart-led-lamp.png']->id,
                'variants' => [
                    ['variant' => '', 'sku' => 'DEMO-LAMP-QI-01', 'price' => 75.00, 'qty' => 260],
                ],
                'tiers' => [
                    ['min_qty' => 10, 'max_qty' => 29, 'price' => 64.00],
                    ['min_qty' => 30, 'max_qty' => 99, 'price' => 56.00],
                    ['min_qty' => 100, 'max_qty' => null, 'price' => 49.00],
                ],
            ],
            [
                'slug' => 'demo-ws-nvme-ssd-1tb',
                'name' => 'UltraSpeed NVMe 1TB External SSD (Distributor Pack)',
                'description' => '<p>1050 MB/s rugged aluminum USB 3.2 Gen 2 external NVMe solid-state drive built for creators and IT rollouts.</p>',
                'unit_price' => 115.00,
                'purchase_price' => 68.00,
                'min_qty' => 1,
                'upload' => $uploads['ws-nvme-ssd.png']->id,
                'variants' => [
                    ['variant' => '', 'sku' => 'DEMO-SSD-1TB-01', 'price' => 115.00, 'qty' => 240],
                ],
                'tiers' => [
                    ['min_qty' => 5, 'max_qty' => 14, 'price' => 98.00],
                    ['min_qty' => 15, 'max_qty' => 49, 'price' => 89.00],
                    ['min_qty' => 50, 'max_qty' => null, 'price' => 82.00],
                ],
            ],
        ];

        $productsBySlug = [];
        foreach ($wholesaleSpecs as $spec) {
            $productsBySlug[$spec['slug']] = $this->upsertDemoWholesaleProduct($spec, $wholesaleCategory->id, $adminId);
        }

        // 4. 4 Demo Group Products (Bundles) satisfying Corrections #10 & #11
        $charger = $productsBySlug['demo-ws-usb-c-gan-charger'];
        $headset = $productsBySlug['demo-ws-anc-headset'];
        $tshirt = $productsBySlug['demo-ws-cotton-tshirt'];
        $tumbler = $productsBySlug['demo-ws-thermal-tumbler'];
        $lamp = $productsBySlug['demo-ws-smart-led-lamp'];
        $ssd = $productsBySlug['demo-ws-nvme-ssd-1tb'];

        $bundleSpecs = [
            [
                'slug' => 'demo-bundle-creator-desk-pro',
                'name' => 'Creator Desk Pro Bundle',
                'description' => 'Build your studio workstation: pick core ANC audio (18% off), add 1–2 power/storage essentials (18% off), and claim a free desk bonus item.',
                'category_id' => $bundleCategory->id,
                'thumbnail_img' => (string) $uploads['bundle-creator-desk.png']->id,
                'deal_type' => 'custom',
                'pricing_mode' => 'sum_slots',
                'buy_quantity' => 2,
                'free_quantity' => 1,
                'has_discount' => false,
                'discount_amount' => null,
                'discount_type' => 'percentage',
                'bundle_price' => null,
                'published' => true,
                'featured' => true,
                'active' => true,
                'slots' => [
                    [
                        'name' => 'Core Audio',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'percent',
                        'discount_value' => 18.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $headset->id],
                        ],
                    ],
                    [
                        'name' => 'Power & Storage',
                        'min_qty' => 1,
                        'max_qty' => 2,
                        'is_required' => true,
                        'allow_duplicates' => true,
                        'discount_type' => 'percent',
                        'discount_value' => 18.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $charger->id],
                            ['product_id' => $ssd->id],
                        ],
                    ],
                    [
                        'name' => 'Free Desk Bonus',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => true,
                        'items' => [
                            ['product_id' => $tumbler->id],
                            ['product_id' => $tshirt->id],
                        ],
                    ],
                ],
            ],
            [
                // Correction #10: sum_slots so optional add-on slot is cleanly supported
                'slug' => 'demo-bundle-smart-home-kit',
                'name' => 'Smart Home Coffee & Living Kit',
                'description' => 'Upgrade your desk & living space with ambient LED lighting, a pair of insulated Nordic tumblers, and an optional organic crewneck add-on — all 18% off.',
                'category_id' => $bundleCategory->id,
                'thumbnail_img' => (string) $uploads['bundle-smart-home.png']->id,
                'deal_type' => 'custom',
                'pricing_mode' => 'sum_slots',
                'buy_quantity' => 3,
                'free_quantity' => 0,
                'has_discount' => true,
                'discount_amount' => 18.00,
                'discount_type' => 'percentage',
                'bundle_price' => null,
                'published' => true,
                'featured' => true,
                'active' => true,
                'slots' => [
                    [
                        'name' => 'Ambient Lighting or Power',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $lamp->id],
                            ['product_id' => $charger->id],
                        ],
                    ],
                    [
                        'name' => 'Everyday Drinkware (Pick 2)',
                        'min_qty' => 2,
                        'max_qty' => 2,
                        'is_required' => true,
                        'allow_duplicates' => true,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $tumbler->id],
                        ],
                    ],
                    [
                        'name' => 'Optional Lounge Apparel',
                        'min_qty' => 0,
                        'max_qty' => 1,
                        'is_required' => false,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $tshirt->id],
                        ],
                    ],
                ],
            ],
            [
                // Correction #11: Free slot has its own explicit lower-priced allowed list
                'slug' => 'demo-bundle-buy3-get1-essentials',
                'name' => 'Buy 3 Get 1 Free Essentials Pack',
                'description' => 'Mix and match any 3 paid tech essentials (10% off each) and choose 1 complimentary lifestyle gift from our dedicated gift tier.',
                'category_id' => $bundleCategory->id,
                'thumbnail_img' => (string) $uploads['bundle-buy3-get1.png']->id,
                'deal_type' => 'buy_3_get_1_free',
                'pricing_mode' => 'sum_slots',
                'buy_quantity' => 3,
                'free_quantity' => 1,
                'has_discount' => false,
                'discount_amount' => null,
                'discount_type' => 'percentage',
                'bundle_price' => null,
                'published' => true,
                'featured' => true,
                'active' => true,
                'slots' => [
                    [
                        'name' => 'Pick 3 Paid Tech Essentials',
                        'min_qty' => 3,
                        'max_qty' => 3,
                        'is_required' => true,
                        'allow_duplicates' => true,
                        'discount_type' => 'percent',
                        'discount_value' => 10.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $charger->id],
                            ['product_id' => $lamp->id],
                            ['product_id' => $ssd->id],
                        ],
                    ],
                    [
                        'name' => 'Pick 1 Free Bonus Gift',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => true,
                        'items' => [
                            ['product_id' => $tshirt->id],
                            ['product_id' => $tumbler->id],
                        ],
                    ],
                ],
            ],
            [
                // Correction #10: Fixed-price bundle with every slot required & min_qty === max_qty
                'slug' => 'demo-bundle-b2b-office-fixed',
                'name' => 'B2B Office Starter Fixed Pack',
                'description' => 'Complete corporate onboarding kit at one guaranteed flat bundle price: ANC headset, smart desk lighting or GaN charger, and a thermal tumbler.',
                'category_id' => $bundleCategory->id,
                'thumbnail_img' => (string) $uploads['bundle-b2b-office.png']->id,
                'deal_type' => 'custom',
                'pricing_mode' => 'fixed',
                'buy_quantity' => 3,
                'free_quantity' => 0,
                'has_discount' => false,
                'discount_amount' => null,
                'discount_type' => 'percentage',
                'bundle_price' => 199.00,
                'published' => true,
                'featured' => true,
                'active' => true,
                'slots' => [
                    [
                        'name' => 'Workstation Audio',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $headset->id],
                        ],
                    ],
                    [
                        'name' => 'Desk Lighting or Power',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $lamp->id],
                            ['product_id' => $charger->id],
                        ],
                    ],
                    [
                        'name' => 'Corporate Tumbler',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'allow_duplicates' => false,
                        'discount_type' => 'none',
                        'discount_value' => 0.00,
                        'is_free' => false,
                        'items' => [
                            ['product_id' => $tumbler->id],
                        ],
                    ],
                ],
            ],
        ];

        $groupService = app(GroupProductService::class);
        foreach ($bundleSpecs as $spec) {
            $groupService->validateDefinition($spec);
            $this->upsertDemoBundle($spec);
        }

        // 5. Ensure homepage showcase sections exist and clear caches
        HomepageService::ensureCommerceShowcaseSections();
        HomepageService::clearCache();
        PricingService::flush();
    }

    /**
     * Cleanly remove all demo records marked with `is_demo = 1` without touching real store data.
     */
    public static function cleanup(): array
    {
        return DB::transaction(function () {
            $demoBundleIds = GroupProduct::where('is_demo', 1)->pluck('id')->all();
            if (!empty($demoBundleIds)) {
                $slotIds = GroupProductSlot::whereIn('group_product_id', $demoBundleIds)->pluck('id')->all();
                if (!empty($slotIds)) {
                    GroupProductSlotItem::whereIn('group_product_slot_id', $slotIds)->delete();
                    GroupProductSlot::whereIn('id', $slotIds)->delete();
                }
                GroupProduct::whereIn('id', $demoBundleIds)->delete();
            }

            $demoProductIds = Product::where('is_demo', 1)->pluck('id')->all();
            if (!empty($demoProductIds)) {
                $stockIds = ProductStock::whereIn('product_id', $demoProductIds)->pluck('id')->all();
                if (!empty($stockIds)) {
                    WholesalePrice::whereIn('product_stock_id', $stockIds)->delete();
                    ProductStock::whereIn('id', $stockIds)->delete();
                }
                DB::table('product_categories')->whereIn('product_id', $demoProductIds)->delete();
                ProductTranslation::whereIn('product_id', $demoProductIds)->delete();
                Product::whereIn('id', $demoProductIds)->delete();
            }

            $demoCategoryIds = Category::where('is_demo', 1)->pluck('id')->all();
            if (!empty($demoCategoryIds)) {
                CategoryTranslation::whereIn('category_id', $demoCategoryIds)->delete();
                Category::whereIn('id', $demoCategoryIds)->delete();
            }

            $demoUploads = Upload::where('is_demo', 1)->count();
            Upload::where('is_demo', 1)->forceDelete();

            HomepageService::clearCache();
            PricingService::flush();

            return [
                'bundles_removed' => count($demoBundleIds),
                'products_removed' => count($demoProductIds),
                'categories_removed' => count($demoCategoryIds),
                'uploads_removed' => $demoUploads,
            ];
        });
    }

    private function upsertDemoCategory(array $data): Category
    {
        $category = Category::where('slug', $data['slug'])->first();
        if (!$category) {
            $category = new Category();
            $category->parent_id = 0;
            $category->level = 0;
            $category->commision_rate = 0;
            $category->digital = 0;
            $category->featured = 1;
            $category->top = 0;
            $category->slug = $data['slug'];
        }

        $category->name = $data['name'];
        $category->discount = $data['discount'];
        $category->discount_type = $data['discount_type'];
        $category->discount_start_date = null;
        $category->discount_end_date = null;
        $category->wholesale_discount = $data['wholesale_discount'];
        $category->wholesale_discount_type = $data['wholesale_discount_type'];
        $category->wholesale_discount_start_date = null;
        $category->wholesale_discount_end_date = null;
        $category->apply_to_subcategories = $data['apply_to_subcategories'];
        $category->apply_to_seller_products = $data['apply_to_seller_products'];
        $category->order_level = $data['order_level'];
        $category->banner = $data['banner'] ?? null;
        if (Schema::hasColumn('categories', 'is_demo')) {
            $category->is_demo = 1;
        }
        $category->save();

        CategoryTranslation::updateOrCreate(
            ['category_id' => $category->id, 'lang' => 'en'],
            ['name' => $data['name']]
        );

        return $category;
    }

    private function upsertDemoWholesaleProduct(array $spec, int $categoryId, int $adminId): Product
    {
        $variants = $spec['variants'];
        $hasNamedVariants = count($variants) > 1 || ($variants[0]['variant'] ?? '') !== '';
        $totalStock = array_sum(array_map(fn ($v) => (int) $v['qty'], $variants));

        $product = Product::where('slug', $spec['slug'])->first();
        if (!$product) {
            $product = new Product();
            $product->slug = $spec['slug'];
        }

        $product->name = $spec['name'];
        $product->added_by = 'admin';
        $product->user_id = $adminId;
        $product->category_id = $categoryId;
        $product->photos = (string) $spec['upload'];
        $product->thumbnail_img = (string) $spec['upload'];
        $product->tags = 'demo,wholesale,bulk,b2b';
        $product->description = $spec['description'];
        $product->unit_price = $spec['unit_price'];
        $product->purchase_price = $spec['purchase_price'];
        $product->variant_product = $hasNamedVariants ? 1 : 0;
        $product->attributes = json_encode([]);
        $product->choice_options = json_encode([]);
        $product->colors = json_encode([]);
        $product->published = 1;
        $product->approved = 1;
        $product->featured = 1;
        $product->todays_deal = 0;
        $product->wholesale_product = 1;
        $product->stock_visibility_state = 'quantity';
        $product->stock_tracking = 1;
        $product->current_stock = $totalStock;
        $product->unit = 'pc';
        $product->min_qty = $spec['min_qty'];
        $product->low_stock_quantity = 10;
        $product->discount = 0;
        $product->discount_type = 'percent';
        $product->discount_start_date = null;
        $product->discount_end_date = null;
        $product->shipping_type = 'flat_rate';
        $product->shipping_cost = 0;
        $product->cash_on_delivery = 1;
        $product->digital = 0;
        $product->meta_title = $spec['name'];
        $product->meta_description = strip_tags($spec['description']);
        if (Schema::hasColumn('products', 'is_demo')) {
            $product->is_demo = 1;
        }
        if (Schema::hasColumn('products', 'archived_at')) {
            $product->archived_at = null;
        }
        $product->save();

        ProductTranslation::updateOrCreate(
            ['product_id' => $product->id, 'lang' => 'en'],
            [
                'name' => $spec['name'],
                'unit' => 'pc',
                'description' => $spec['description'],
            ]
        );

        DB::table('product_categories')->updateOrInsert(
            ['product_id' => $product->id, 'category_id' => $categoryId],
            ['product_id' => $product->id, 'category_id' => $categoryId]
        );

        $keptStockIds = [];
        foreach ($variants as $v) {
            $stock = ProductStock::firstOrNew([
                'product_id' => $product->id,
                'variant' => $v['variant'],
            ]);
            $stock->sku = $v['sku'];
            $stock->price = $v['price'];
            $stock->qty = $v['qty'];
            $stock->image = (string) $spec['upload'];
            $stock->save();

            $keptStockIds[] = $stock->id;

            $keptMinQtys = [];
            foreach ($spec['tiers'] as $tier) {
                WholesalePrice::updateOrCreate(
                    [
                        'product_stock_id' => $stock->id,
                        'min_qty' => (int) $tier['min_qty'],
                    ],
                    [
                        'max_qty' => $tier['max_qty'] !== null ? (int) $tier['max_qty'] : null,
                        'price' => (float) $tier['price'],
                    ]
                );
                $keptMinQtys[] = (int) $tier['min_qty'];
            }
            WholesalePrice::where('product_stock_id', $stock->id)
                ->whereNotIn('min_qty', $keptMinQtys)
                ->delete();
        }

        ProductStock::where('product_id', $product->id)
            ->whereNotIn('id', $keptStockIds)
            ->delete();

        return $product;
    }

    private function upsertDemoBundle(array $spec): GroupProduct
    {
        $gp = GroupProduct::updateOrCreate(
            ['slug' => $spec['slug']],
            [
                'name' => $spec['name'],
                'description' => $spec['description'],
                'category_id' => $spec['category_id'],
                'thumbnail_img' => $spec['thumbnail_img'],
                'deal_type' => $spec['deal_type'],
                'pricing_mode' => $spec['pricing_mode'],
                'buy_quantity' => $spec['buy_quantity'],
                'free_quantity' => $spec['free_quantity'],
                'has_discount' => $spec['has_discount'],
                'discount_amount' => $spec['discount_amount'],
                'discount_type' => $spec['discount_type'],
                'bundle_price' => $spec['bundle_price'],
                'refundable' => true,
                'published' => $spec['published'],
                'featured' => $spec['featured'],
                'active' => $spec['active'],
                'meta_title' => $spec['name'],
                'meta_description' => $spec['description'],
                'is_demo' => true,
            ]
        );

        $keptSlotIds = [];
        foreach (array_values($spec['slots']) as $idx => $slotData) {
            $slot = GroupProductSlot::updateOrCreate(
                [
                    'group_product_id' => $gp->id,
                    'sort_order' => $idx + 1,
                ],
                [
                    'name' => $slotData['name'],
                    'min_qty' => (int) $slotData['min_qty'],
                    'max_qty' => (int) $slotData['max_qty'],
                    'is_required' => (bool) $slotData['is_required'],
                    'allow_duplicates' => (bool) $slotData['allow_duplicates'],
                    'discount_type' => $slotData['discount_type'],
                    'discount_value' => (float) $slotData['discount_value'],
                    'is_free' => (bool) $slotData['is_free'],
                ]
            );
            $keptSlotIds[] = $slot->id;

            $keptProductIds = [];
            foreach (array_values($slotData['items']) as $iIdx => $itemData) {
                $pid = (int) $itemData['product_id'];
                GroupProductSlotItem::updateOrCreate(
                    [
                        'group_product_slot_id' => $slot->id,
                        'product_id' => $pid,
                    ],
                    [
                        'product_stock_id' => $itemData['product_stock_id'] ?? null,
                        'override_price' => $itemData['override_price'] ?? null,
                        'sort_order' => $iIdx + 1,
                    ]
                );
                $keptProductIds[] = $pid;
            }
            GroupProductSlotItem::where('group_product_slot_id', $slot->id)
                ->whereNotIn('product_id', $keptProductIds)
                ->delete();
        }

        $removedSlots = GroupProductSlot::where('group_product_id', $gp->id)
            ->whereNotIn('id', $keptSlotIds)
            ->pluck('id')
            ->all();
        if (!empty($removedSlots)) {
            GroupProductSlotItem::whereIn('group_product_slot_id', $removedSlots)->delete();
            GroupProductSlot::whereIn('id', $removedSlots)->delete();
        }

        return $gp;
    }

    private function ensureDemoUpload(string $filename, array $spec, int $adminId): Upload
    {
        $dir = public_path('uploads/demo');
        if (!File::isDirectory($dir)) {
            File::makeDirectory($dir, 0755, true);
        }

        $fullPath = $dir . DIRECTORY_SEPARATOR . $filename;
        if (!File::exists($fullPath)) {
            $this->renderStudioCardPng($fullPath, $spec);
        }

        $relPath = 'uploads/demo/' . $filename;
        $size = File::exists($fullPath) ? (int) File::size($fullPath) : 0;

        return Upload::withTrashed()->updateOrCreate(
            ['file_name' => $relPath],
            [
                'file_original_name' => pathinfo($filename, PATHINFO_FILENAME),
                'user_id' => $adminId,
                'extension' => 'png',
                'type' => 'image',
                'file_size' => $size,
                'is_demo' => 1,
                'deleted_at' => null,
            ]
        );
    }

    private function renderStudioCardPng(string $path, array $spec): void
    {
        if (!extension_loaded('gd')) {
            return;
        }

        $w = 800;
        $h = 800;
        $im = imagecreatetruecolor($w, $h);
        imagealphablending($im, true);
        imagesavealpha($im, true);

        [$r1, $g1, $b1] = $spec['bg1'];
        [$r2, $g2, $b2] = $spec['bg2'];
        [$ar, $ag, $ab] = $spec['accent'];

        // Vertical soft studio gradient
        for ($y = 0; $y < $h; $y++) {
            $t = $y / ($h - 1);
            $r = (int) round($r1 + ($r2 - $r1) * $t);
            $g = (int) round($g1 + ($g2 - $g1) * $t);
            $b = (int) round($b1 + ($b2 - $b1) * $t);
            $col = imagecolorallocate($im, $r, $g, $b);
            imageline($im, 0, $y, $w, $y, $col);
        }

        $white = imagecolorallocate($im, 255, 255, 255);
        $accent = imagecolorallocate($im, $ar, $ag, $ab);
        $accentSoft = imagecolorallocatealpha($im, $ar, $ag, $ab, 108);
        $shadow = imagecolorallocatealpha($im, 15, 23, 42, 112);
        $ink = imagecolorallocate($im, 15, 23, 42);
        $muted = imagecolorallocate($im, 71, 85, 105);

        // Soft studio floor spotlight & decorative halo
        imagefilledellipse($im, 400, 350, 460, 460, $accentSoft);
        imagefilledellipse($im, 400, 520, 340, 44, $shadow);

        // Minimalist product/bundle geometric artwork
        $this->drawProductIllustration($im, $spec['icon'], $accent, $white, $ink);

        // Top pill badge
        $badge = (string) $spec['badge'];
        imagefilledrectangle($im, 56, 52, 260, 96, $accent);

        $fontBold = 'C:\\Windows\\Fonts\\segoeuib.ttf';
        $fontReg = 'C:\\Windows\\Fonts\\segoeui.ttf';
        $hasTtf = function_exists('imagettftext') && File::exists($fontBold) && File::exists($fontReg);

        if ($hasTtf) {
            imagettftext($im, 15, 0, 74, 81, $white, $fontBold, $badge);
            // Bottom editorial caption panel
            imagefilledrectangle($im, 56, 610, 744, 744, $white);
            imagettftext($im, 32, 0, 88, 672, $ink, $fontBold, (string) $spec['title']);
            imagettftext($im, 16, 0, 88, 712, $muted, $fontReg, (string) $spec['subtitle']);
            // Accent bar on left of caption card
            imagefilledrectangle($im, 56, 610, 66, 744, $accent);
        } else {
            imagestring($im, 5, 76, 66, $badge, $white);
            imagefilledrectangle($im, 56, 610, 744, 744, $white);
            imagestring($im, 5, 88, 650, (string) $spec['title'], $ink);
            imagestring($im, 4, 88, 690, (string) $spec['subtitle'], $muted);
        }

        imagepng($im, $path, 6);
        imagedestroy($im);
    }

    private function drawProductIllustration($im, string $icon, int $accent, int $white, int $ink): void
    {
        $slate = imagecolorallocate($im, 51, 65, 85);
        $light = imagecolorallocate($im, 248, 250, 252);

        switch ($icon) {
            case 'charger':
                imagefilledrectangle($im, 290, 210, 440, 470, $white);
                imagerectangle($im, 290, 210, 440, 470, $accent);
                imagefilledrectangle($im, 455, 250, 565, 470, $ink);
                imagefilledrectangle($im, 330, 270, 400, 292, $accent);
                imagefilledrectangle($im, 330, 315, 400, 337, $accent);
                imagefilledrectangle($im, 488, 300, 535, 318, $white);
                break;
            case 'headset':
                imagesetthickness($im, 18);
                imagearc($im, 400, 340, 280, 280, 180, 360, $ink);
                imagesetthickness($im, 1);
                imagefilledellipse($im, 265, 390, 96, 148, $ink);
                imagefilledellipse($im, 535, 390, 96, 148, $ink);
                imagefilledellipse($im, 275, 390, 48, 108, $slate);
                imagefilledellipse($im, 525, 390, 48, 108, $slate);
                break;
            case 'tshirt':
                imagefilledrectangle($im, 260, 240, 540, 315, $ink);
                imagefilledrectangle($im, 275, 325, 555, 400, $accent);
                imagefilledrectangle($im, 250, 410, 530, 485, $slate);
                break;
            case 'tumbler':
                imagefilledrectangle($im, 255, 235, 345, 485, $accent);
                imagefilledrectangle($im, 355, 210, 445, 485, $ink);
                imagefilledrectangle($im, 455, 235, 545, 485, $white);
                imagefilledrectangle($im, 250, 215, 350, 240, $ink);
                imagefilledrectangle($im, 350, 190, 450, 215, $slate);
                imagefilledrectangle($im, 450, 215, 550, 240, $accent);
                break;
            case 'lamp':
                imagefilledrectangle($im, 310, 465, 500, 495, $ink);
                imagesetthickness($im, 14);
                imageline($im, 420, 465, 355, 320, $slate);
                imageline($im, 355, 320, 465, 225, $slate);
                imagesetthickness($im, 1);
                imagefilledrectangle($im, 415, 200, 530, 235, $accent);
                imagefilledellipse($im, 470, 255, 110, 36, $light);
                break;
            case 'ssd':
                imagefilledrectangle($im, 285, 220, 515, 470, $ink);
                imagefilledrectangle($im, 305, 240, 495, 450, $slate);
                imagefilledrectangle($im, 340, 320, 460, 344, $accent);
                imagefilledrectangle($im, 375, 455, 425, 475, $white);
                break;
            default:
                // Curated multi-slot bundle composition (3 distinct cards)
                imagefilledrectangle($im, 200, 235, 340, 445, $white);
                imagerectangle($im, 200, 235, 340, 445, $accent);
                imagefilledellipse($im, 270, 340, 82, 82, $accent);

                imagefilledrectangle($im, 330, 200, 470, 460, $ink);
                imagefilledellipse($im, 400, 330, 88, 88, $white);

                imagefilledrectangle($im, 460, 250, 600, 455, $accent);
                imagefilledrectangle($im, 495, 310, 565, 395, $white);
                break;
        }
    }
}
