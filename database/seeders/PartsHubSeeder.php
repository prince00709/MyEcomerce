<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\HeaderMenuItem;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\ProductTranslation;
use App\Models\ProductVehicleFitment;
use App\Models\User;
use App\Models\VehicleEngine;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\VehicleYear;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PartsHubSeeder extends Seeder
{
    public function run()
    {
        $admin = User::where('user_type', 'admin')->orderBy('id')->first()
            ?: User::orderBy('id')->first();
        $adminId = $admin ? $admin->id : 1;

        $this->command?->info('Unpublishing existing demo products...');
        Product::query()->update([
            'published' => 0,
            'featured' => 0,
            'todays_deal' => 0,
        ]);

        $this->seedBranding();
        $categoryMap = $this->seedCategories();
        $brandMap = $this->seedBrands();
        $vehicles = $this->seedVehicles();
        $this->seedProducts($adminId, $categoryMap, $brandMap, $vehicles);
        $this->seedHeaderMenu($categoryMap);
        $this->seedHomepageSettings($categoryMap);

        Cache::forget('business_settings');
        Cache::flush();

        $this->command?->info('PartsHub catalog seeded successfully.');
    }

    protected function upsertSetting(string $type, $value, $lang = null): void
    {
        $query = BusinessSetting::where('type', $type);
        if ($lang !== null) {
            $query->where('lang', $lang);
        } else {
            $query->where(function ($q) {
                $q->whereNull('lang')->orWhere('lang', '');
            });
        }
        $row = $query->first();
        $encoded = is_array($value) ? json_encode($value) : $value;
        if ($row) {
            DB::table('business_settings')->where('id', $row->id)->update([
                'value' => $encoded,
                'updated_at' => now(),
            ]);
        } else {
            DB::table('business_settings')->insert([
                'type' => $type,
                'value' => $encoded,
                'lang' => $lang,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    protected function seedBranding(): void
    {
        $pairs = [
            'website_name' => 'PartsHub',
            'site_name' => 'PartsHub',
            'site_motto' => 'Your Trusted Destination for Quality Auto Spare Parts.',
            'meta_title' => 'PartsHub | Quality Auto Spare Parts',
            'meta_description' => 'Shop OEM and aftermarket auto spare parts. Search by vehicle, OEM number, SKU or part name.',
            'meta_keywords' => 'auto parts, spare parts, OEM, brake pads, oil filter, PartsHub',
            'homepage_select' => 'metro',
            'metro_featured_categories_eyebrow' => 'Shop By Category',
            'metro_featured_categories_title' => 'Popular Spare Parts Categories',
            'metro_featured_categories_subtitle' => 'Browse engine, brake, electrical and more — quality parts for every vehicle.',
            'metro_best_selling_eyebrow' => 'Top Sellers',
            'metro_best_selling_title' => 'Best Selling Spare Parts',
            'metro_best_selling_subtitle' => 'Trusted parts chosen by workshops and drivers alike.',
            'metro_newest_products_eyebrow' => 'Just Arrived',
            'metro_newest_products_title' => 'New Spare Parts',
            'metro_newest_products_subtitle' => 'Fresh stock of OEM and aftermarket components.',
            'metro_banner1_eyebrow' => 'Explore',
            'metro_banner1_title' => 'Shop by Parts Category',
            'metro_banner1_subtitle' => 'Find the right component for your vehicle fast.',
            'metro_press_eyebrow' => 'PartsHub Quality',
            'metro_press_title' => 'Genuine Fit. Reliable Performance.',
            'metro_press_subtitle' => 'OEM and quality aftermarket spare parts with vehicle compatibility.',
            'metro_group_categories_eyebrow' => 'Value Packs',
            'metro_group_categories_title' => 'Service Kits & Bundles',
            'metro_group_categories_subtitle' => 'Save with curated maintenance kits for popular vehicles.',
            'blog_section_title' => 'Automotive Guides',
            'blog_section_subtitle' => 'Tips on maintenance, fitment and choosing the right spare parts.',
            'about_us_title' => 'About PartsHub',
            'about_us_description' => '<p>PartsHub is your trusted destination for quality auto spare parts. We help drivers and workshops find compatible OEM and aftermarket components with clear vehicle fitment information.</p><p>From engine and brake systems to electrical and body parts, our catalog is built for accurate search by part number, OEM number and vehicle.</p>',
            'contact_address' => 'Update your business address in Admin → Website → Home → Contact',
            'contact_phone' => '+8800000000000',
            'contact_email' => 'support@partshub.local',
        ];

        foreach ($pairs as $type => $value) {
            $this->upsertSetting($type, $value);
            // Also set for default lang variants used by metro editor
            $this->upsertSetting($type, $value, 'en');
        }
    }

    protected function seedCategories(): array
    {
        $tree = [
            'Engine & Engine Parts' => ['Engine Oil', 'Oil Filter', 'Air Filter', 'Fuel Filter', 'Pistons', 'Engine Valves', 'Timing Belt'],
            'Brake System' => ['Brake Pads', 'Brake Discs', 'Brake Calipers', 'Brake Shoes', 'Brake Master Cylinder'],
            'Electrical & Electronics' => ['Batteries', 'Alternators', 'Starters', 'Headlights', 'Tail Lights', 'Sensors', 'Ignition Coils'],
            'Suspension & Steering' => ['Shock Absorbers', 'Struts', 'Ball Joints', 'Tie Rod Ends', 'Steering Pumps'],
            'Transmission & Drivetrain' => ['Clutch Kits', 'Gearbox Parts', 'Drive Shafts', 'CV Joints'],
            'Cooling System' => ['Radiators', 'Water Pumps', 'Thermostats', 'Cooling Fans'],
            'Body & Exterior Parts' => ['Bumpers', 'Mirrors', 'Grilles', 'Fenders', 'Door Handles', 'Wipers'],
            'Interior Accessories' => ['Seat Covers', 'Floor Mats', 'Steering Covers', 'Dashboard Accessories'],
        ];

        // Soft-hide old top categories from menus by pushing order down
        Category::where('level', 0)->update(['order_level' => 900, 'featured' => 0, 'top' => 0]);

        $map = [];
        $order = 1;
        foreach ($tree as $parentName => $children) {
            $parent = $this->upsertCategory($parentName, 0, 0, $order++, true);
            $map[$parentName] = $parent;
            $childOrder = 1;
            foreach ($children as $childName) {
                $child = $this->upsertCategory($childName, $parent->id, 1, $childOrder++);
                $map[$childName] = $child;
            }
        }
        return $map;
    }

    protected function upsertCategory(string $name, int $parentId, int $level, int $order, bool $featured = false): Category
    {
        $slug = Str::slug($name);
        $cat = Category::where('slug', $slug)->first();
        if (!$cat) {
            $cat = new Category();
            $cat->slug = $slug;
        }
        $cat->name = $name;
        $cat->parent_id = $parentId;
        $cat->level = $level;
        $cat->order_level = $order;
        $cat->featured = $featured ? 1 : 0;
        $cat->top = $featured ? 1 : 0;
        $cat->digital = 0;
        $cat->meta_title = $name . ' | PartsHub';
        $cat->meta_description = 'Shop ' . $name . ' spare parts at PartsHub.';
        $cat->save();
        return $cat;
    }

    protected function seedBrands(): array
    {
        $names = ['Bosch', 'Denso', 'NGK', 'Brembo', 'Mann-Filter', 'Gates', 'Valeo', 'ACDelco', 'KYB', 'Philips'];
        $map = [];
        foreach ($names as $name) {
            $slug = Str::slug($name);
            $brand = Brand::where('slug', $slug)->first();
            if (!$brand) {
                $brand = new Brand();
                $brand->slug = $slug;
            }
            $brand->name = $name;
            $brand->meta_title = $name . ' Auto Parts | PartsHub';
            $brand->meta_description = 'Buy ' . $name . ' spare parts at PartsHub.';
            $brand->top = 1;
            $brand->save();
            $map[$name] = $brand;
        }
        return $map;
    }

    protected function seedVehicles(): array
    {
        $data = [
            'Toyota' => [
                'Corolla' => ['years' => [2015, 2024], 'engines' => [['1.5L Dual VVT-i', '1.5L', 'Petrol'], ['1.8L Hybrid', '1.8L', 'Hybrid']]],
                'Hilux' => ['years' => [2016, 2024], 'engines' => [['2.4L Diesel', '2.4L', 'Diesel'], ['2.8L Diesel', '2.8L', 'Diesel']]],
            ],
            'Honda' => [
                'Civic' => ['years' => [2016, 2024], 'engines' => [['1.5L Turbo', '1.5L', 'Petrol'], ['1.8L i-VTEC', '1.8L', 'Petrol']]],
                'City' => ['years' => [2014, 2023], 'engines' => [['1.5L i-VTEC', '1.5L', 'Petrol']]],
            ],
            'Suzuki' => [
                'Swift' => ['years' => [2017, 2024], 'engines' => [['1.2L DualJet', '1.2L', 'Petrol']]],
                'Alto' => ['years' => [2014, 2024], 'engines' => [['0.8L', '0.8L', 'Petrol']]],
            ],
            'Hyundai' => [
                'Tucson' => ['years' => [2016, 2024], 'engines' => [['2.0L Petrol', '2.0L', 'Petrol'], ['2.0L Diesel', '2.0L', 'Diesel']]],
            ],
            'Nissan' => [
                'X-Trail' => ['years' => [2015, 2023], 'engines' => [['2.0L', '2.0L', 'Petrol'], ['2.5L', '2.5L', 'Petrol']]],
            ],
            'Mitsubishi' => [
                'Pajero Sport' => ['years' => [2016, 2024], 'engines' => [['2.4L Diesel', '2.4L', 'Diesel']]],
            ],
            'Ford' => [
                'Ranger' => ['years' => [2015, 2024], 'engines' => [['2.0L Bi-Turbo', '2.0L', 'Diesel'], ['3.2L Diesel', '3.2L', 'Diesel']]],
            ],
            'Mazda' => [
                'CX-5' => ['years' => [2017, 2024], 'engines' => [['2.0L Skyactiv', '2.0L', 'Petrol'], ['2.5L Skyactiv', '2.5L', 'Petrol']]],
            ],
        ];

        $out = [];
        $sort = 1;
        foreach ($data as $makeName => $models) {
            $make = VehicleMake::updateOrCreate(
                ['slug' => Str::slug($makeName)],
                ['name' => $makeName, 'status' => 1, 'sort' => $sort++]
            );
            $out[$makeName] = ['make' => $make, 'models' => []];
            foreach ($models as $modelName => $meta) {
                $model = VehicleModel::updateOrCreate(
                    ['vehicle_make_id' => $make->id, 'slug' => Str::slug($modelName)],
                    ['name' => $modelName, 'status' => 1]
                );
                $year = VehicleYear::updateOrCreate(
                    [
                        'vehicle_model_id' => $model->id,
                        'year_start' => $meta['years'][0],
                        'year_end' => $meta['years'][1],
                    ],
                    []
                );
                $engines = [];
                foreach ($meta['engines'] as $eng) {
                    $engines[] = VehicleEngine::updateOrCreate(
                        [
                            'vehicle_model_id' => $model->id,
                            'name' => $eng[0],
                        ],
                        ['capacity' => $eng[1], 'fuel_type' => $eng[2]]
                    );
                }
                $out[$makeName]['models'][$modelName] = [
                    'model' => $model,
                    'year' => $year,
                    'engines' => $engines,
                ];
            }
        }
        return $out;
    }

    protected function seedProducts(int $adminId, array $cats, array $brands, array $vehicles): void
    {
        $samples = [
            [
                'name' => 'Oil Filter — Toyota Corolla Compatible',
                'category' => 'Oil Filter',
                'brand' => 'Mann-Filter',
                'oem' => '90915-YZZD2',
                'part' => 'PH-COR-OF-01',
                'price' => 450,
                'type' => 'oem',
                'fit' => [['Toyota', 'Corolla']],
            ],
            [
                'name' => 'Air Filter Element — Honda Civic',
                'category' => 'Air Filter',
                'brand' => 'Bosch',
                'oem' => '17220-5AA-A00',
                'part' => 'PH-CIV-AF-01',
                'price' => 890,
                'type' => 'aftermarket',
                'fit' => [['Honda', 'Civic']],
            ],
            [
                'name' => 'Front Brake Pad Set — Ceramic',
                'category' => 'Brake Pads',
                'brand' => 'Brembo',
                'oem' => '04465-0D270',
                'part' => 'PH-BP-FR-01',
                'price' => 3200,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Corolla'], ['Toyota', 'Hilux']],
            ],
            [
                'name' => 'Brake Disc Rotor Pair — Front',
                'category' => 'Brake Discs',
                'brand' => 'Brembo',
                'oem' => '43512-02040',
                'part' => 'PH-BD-FR-01',
                'price' => 5500,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Corolla']],
            ],
            [
                'name' => 'Ignition Coil — Honda City 1.5L',
                'category' => 'Ignition Coils',
                'brand' => 'Denso',
                'oem' => '30520-RTA-003',
                'part' => 'PH-IC-CTY-01',
                'price' => 2100,
                'type' => 'oem',
                'fit' => [['Honda', 'City']],
            ],
            [
                'name' => 'Spark Plug Set Iridium (4pcs)',
                'category' => 'Sensors',
                'brand' => 'NGK',
                'oem' => 'IZFR6K-11',
                'part' => 'PH-SP-IR-01',
                'price' => 1800,
                'type' => 'oem',
                'fit' => [['Honda', 'Civic'], ['Honda', 'City']],
            ],
            [
                'name' => 'Shock Absorber — Front Left',
                'category' => 'Shock Absorbers',
                'brand' => 'KYB',
                'oem' => '339032',
                'part' => 'PH-SA-FL-01',
                'price' => 4200,
                'type' => 'aftermarket',
                'fit' => [['Suzuki', 'Swift']],
            ],
            [
                'name' => 'Timing Belt Kit',
                'category' => 'Timing Belt',
                'brand' => 'Gates',
                'oem' => 'K015419XS',
                'part' => 'PH-TB-KIT-01',
                'price' => 6500,
                'type' => 'aftermarket',
                'fit' => [['Mitsubishi', 'Pajero Sport']],
            ],
            [
                'name' => 'Clutch Kit 3-in-1',
                'category' => 'Clutch Kits',
                'brand' => 'Valeo',
                'oem' => '826722',
                'part' => 'PH-CK-01',
                'price' => 9800,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Hilux'], ['Ford', 'Ranger']],
            ],
            [
                'name' => 'Radiator Assembly — Aluminum',
                'category' => 'Radiators',
                'brand' => 'ACDelco',
                'oem' => '16400-0D140',
                'part' => 'PH-RAD-01',
                'price' => 7500,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Corolla']],
            ],
            [
                'name' => 'Water Pump Assembly',
                'category' => 'Water Pumps',
                'brand' => 'Gates',
                'oem' => 'GWP-412',
                'part' => 'PH-WP-01',
                'price' => 3100,
                'type' => 'aftermarket',
                'fit' => [['Hyundai', 'Tucson']],
            ],
            [
                'name' => 'Headlight Assembly — LED Projector',
                'category' => 'Headlights',
                'brand' => 'Philips',
                'oem' => '81130-0D090',
                'part' => 'PH-HL-LED-01',
                'price' => 12500,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Corolla']],
            ],
            [
                'name' => 'Wiper Blade Set 24"+16"',
                'category' => 'Wipers',
                'brand' => 'Bosch',
                'oem' => '3397004669',
                'part' => 'PH-WB-SET-01',
                'price' => 950,
                'type' => 'aftermarket',
                'fit' => [['Honda', 'Civic'], ['Mazda', 'CX-5']],
            ],
            [
                'name' => 'Car Floor Mat Set — Universal Fit',
                'category' => 'Floor Mats',
                'brand' => 'ACDelco',
                'oem' => 'FM-UNI-4PC',
                'part' => 'PH-FM-01',
                'price' => 1600,
                'type' => 'aftermarket',
                'fit' => [['Suzuki', 'Alto'], ['Suzuki', 'Swift']],
            ],
            [
                'name' => 'Side Mirror Assembly — Right',
                'category' => 'Mirrors',
                'brand' => 'Valeo',
                'oem' => '87910-0D090',
                'part' => 'PH-MIR-R-01',
                'price' => 2800,
                'type' => 'aftermarket',
                'fit' => [['Toyota', 'Corolla']],
            ],
        ];

        foreach ($samples as $sample) {
            $slug = Str::slug($sample['name']);
            $product = Product::where('slug', $slug)->first();
            if (!$product) {
                $product = new Product();
                $product->slug = $slug . '-' . Str::random(5);
            }

            $cat = $cats[$sample['category']] ?? null;
            $brand = $brands[$sample['brand']] ?? null;

            $product->name = $sample['name'];
            $product->added_by = 'admin';
            $product->user_id = $adminId;
            $product->category_id = $cat?->id;
            $product->brand_id = $brand?->id;
            $product->unit_price = $sample['price'];
            $product->purchase_price = round($sample['price'] * 0.7, 2);
            $product->current_stock = 25;
            $product->published = 1;
            $product->approved = 1;
            $product->featured = 1;
            $product->unit = 'pc';
            $product->tags = 'spare parts,auto parts,' . Str::slug($sample['category'], ' ');
            $product->description = '<p>' . e($sample['name']) . ' — quality spare part for compatible vehicles. OEM: ' . e($sample['oem']) . '.</p><p>Verify fitment using the vehicle selector before purchase.</p>';
            $product->oem_number = $sample['oem'];
            $product->part_number = $sample['part'];
            $product->part_condition = 'new';
            $product->part_type = $sample['type'];
            $product->warranty_text = '12 months PartsHub warranty';
            $product->meta_title = $sample['name'] . ' | PartsHub';
            $product->meta_description = 'Buy ' . $sample['name'] . '. OEM ' . $sample['oem'] . ' at PartsHub.';
            $product->digital = 0;
            $product->auction_product = 0;
            $product->wholesale_product = 0;
            $product->discount = 0;
            $product->discount_type = 'amount';
            $product->shipping_type = 'flat_rate';
            $product->shipping_cost = 0;
            $product->save();

            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => env('DEFAULT_LANGUAGE', 'en')],
                ['name' => $sample['name'], 'unit' => 'pc', 'description' => $product->description]
            );

            if ($cat) {
                DB::table('product_categories')->updateOrInsert(
                    ['product_id' => $product->id, 'category_id' => $cat->id],
                    []
                );
            }

            $stock = ProductStock::firstOrNew(['product_id' => $product->id, 'variant' => '']);
            $stock->sku = $sample['part'];
            $stock->price = $sample['price'];
            $stock->qty = 25;
            $stock->save();

            $product->vehicle_fitments()->delete();
            foreach ($sample['fit'] as $fit) {
                [$makeName, $modelName] = $fit;
                $v = $vehicles[$makeName]['models'][$modelName] ?? null;
                if (!$v) {
                    continue;
                }
                ProductVehicleFitment::create([
                    'product_id' => $product->id,
                    'vehicle_make_id' => $vehicles[$makeName]['make']->id,
                    'vehicle_model_id' => $v['model']->id,
                    'vehicle_year_id' => $v['year']->id,
                    'vehicle_engine_id' => $v['engines'][0]->id ?? null,
                ]);
            }
        }
    }

    protected function seedHeaderMenu(array $cats): void
    {
        HeaderMenuItem::query()->delete();

        $items = [
            ['label' => 'Home', 'type' => 'custom', 'link' => '/', 'sort_order' => 1],
            ['label' => 'Shop All Parts', 'type' => 'custom', 'link' => '/search', 'sort_order' => 2],
            ['label' => 'Categories', 'type' => 'all_categories', 'link' => null, 'sort_order' => 3],
            ['label' => 'Shop by Vehicle', 'type' => 'custom', 'link' => '/search?vehicle=1', 'sort_order' => 4],
            ['label' => 'Brands', 'type' => 'custom', 'link' => '/brands', 'sort_order' => 5], // route brands.all
            ['label' => 'Deals & Offers', 'type' => 'custom', 'link' => '/flash-deals', 'sort_order' => 6],
            ['label' => 'Blogs', 'type' => 'custom', 'link' => '/blogs', 'sort_order' => 7],
            ['label' => 'About Us', 'type' => 'custom', 'link' => '/about-us', 'sort_order' => 8],
            ['label' => 'Contact Us', 'type' => 'custom', 'link' => '/contact', 'sort_order' => 9],
        ];

        foreach ($items as $item) {
            HeaderMenuItem::create(array_merge($item, [
                'parent_id' => 0,
                'is_active' => 1,
                'show_children' => 1,
                'target' => '_self',
                'category_id' => null,
            ]));
        }

        // Featured categories for header mega menu
        $featuredIds = collect($cats)
            ->filter(fn ($c) => $c->level == 0)
            ->take(8)
            ->pluck('id')
            ->values()
            ->all();
        $this->upsertSetting('header_selected_categories', json_encode($featuredIds));
    }

    protected function seedHomepageSettings(array $cats): void
    {
        $topIds = collect($cats)->filter(fn ($c) => $c->level == 0)->take(8)->pluck('id')->values()->all();
        $this->upsertSetting('home_categories', json_encode($topIds));
    }
}
