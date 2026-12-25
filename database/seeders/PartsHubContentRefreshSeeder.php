<?php

namespace Database\Seeders;

use App\Models\Blog;
use App\Models\BlogCategory;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\GroupProductSlotItem;
use App\Models\Page;
use App\Models\Product;
use App\Models\Upload;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class PartsHubContentRefreshSeeder extends Seeder
{
    protected string $uploadDir;

    public function run()
    {
        $this->uploadDir = public_path('uploads/all');
        File::ensureDirectoryExists($this->uploadDir);

        $admin = User::where('user_type', 'admin')->orderBy('id')->first()
            ?: User::orderBy('id')->first();
        $adminId = $admin?->id ?? 1;

        $this->command?->info('Refreshing PartsHub content, images, blogs and kits...');

        $this->hideLegacyFashionCategories();
        $this->refreshAboutContactSettings();
        $this->refreshPolicyPages();
        $heroId = $this->importGeneratedHero($adminId);
        $categoryUploads = $this->assignCategoryImages($adminId);
        $this->assignProductImages($adminId);
        $this->refreshBlogs($adminId);
        $this->refreshGroupProducts($adminId);
        $this->attachHomepageBanners($heroId, $categoryUploads);

        Cache::forget('business_settings');
        Cache::flush();

        $this->command?->info('PartsHub content refresh complete.');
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

    protected function hideLegacyFashionCategories(): void
    {
        $legacy = [
            'Baby Clothing', 'Kids Clothing', 'Baby Essentials', 'Baby Care',
            'Kids Footwear', 'Archived Catalog', 'T-Shirt', 'Polo', 'Fashion',
        ];
        Category::query()->where(function ($q) use ($legacy) {
            foreach ($legacy as $term) {
                $q->orWhere('name', 'like', '%' . $term . '%')
                    ->orWhere('slug', 'like', '%' . Str::slug($term) . '%');
            }
        })->update([
            'featured' => 0,
            'top' => 0,
            'order_level' => 999,
        ]);
    }

    protected function refreshAboutContactSettings(): void
    {
        $pairs = [
            'about_us_company_name' => 'PartsHub',
            'about_us_year_established' => '2020',
            'about_us_title' => 'About PartsHub',
            'about_us_subtitle' => 'Your Trusted Destination for Quality Auto Spare Parts.',
            'about_us_description' => '<p>PartsHub is a modern automotive spare parts marketplace built for drivers, workshops and fleet operators who need the right part the first time.</p><p>We focus on OEM and quality aftermarket components with clear vehicle compatibility, part numbers and warranty details — so you can search by vehicle, SKU or OEM number with confidence.</p>',
            'about_us_mission' => 'Make finding compatible auto spare parts simple, accurate and trustworthy.',
            'about_us_vision' => 'Become the preferred destination for quality spare parts across every major vehicle brand.',
            'about_us_values' => 'Compatibility · Genuine Quality · Fast Support · Fair Pricing',
            'about_us_content' => '<p>From engine and brake systems to electrical, suspension, cooling and body parts, PartsHub helps you identify fitment before you buy. Our catalog highlights OEM numbers, part conditions and stock availability so checkout is faster and returns are fewer.</p>',
            'about_us_address' => get_setting('contact_address') ?: 'Update your business address in Admin → Website settings',
            'about_us_email' => get_setting('contact_email') ?: 'support@partshub.local',
            'about_us_phone' => get_setting('contact_phone') ?: '+8800000000000',
            'contact_address' => get_setting('contact_address') ?: 'Update your business address in Admin → Website settings',
            'contact_phone' => get_setting('contact_phone') ?: '+8800000000000',
            'contact_email' => get_setting('contact_email') ?: 'support@partshub.local',
            'site_motto' => 'Your Trusted Destination for Quality Auto Spare Parts.',
            'meta_title' => 'PartsHub | Quality Auto Spare Parts',
            'meta_description' => 'Shop OEM and aftermarket auto spare parts. Search by vehicle, OEM number, SKU or part name.',
        ];

        foreach ($pairs as $type => $value) {
            $this->upsertSetting($type, $value);
            $this->upsertSetting($type, $value, 'en');
        }
    }

    protected function refreshPolicyPages(): void
    {
        $map = [
            'terms_conditions_page' => [
                'title' => 'Terms & Conditions',
                'content' => '<h2>Terms &amp; Conditions — PartsHub</h2><p>Welcome to PartsHub. By browsing and purchasing spare parts from this website, you agree to these terms.</p><h3>Orders &amp; Fitment</h3><p>Customers are responsible for confirming vehicle compatibility using the product fitment information, OEM/part numbers and vehicle selector before placing an order.</p><h3>Pricing &amp; Availability</h3><p>Prices and stock levels may change without notice. An order is confirmed once payment or approved payment method is accepted.</p><h3>Returns</h3><p>Unused parts in original packaging may be eligible for return subject to our return policy and warranty terms shown on each product.</p>',
            ],
            'privacy_policy_page' => [
                'title' => 'Privacy Policy',
                'content' => '<h2>Privacy Policy — PartsHub</h2><p>PartsHub respects your privacy. We collect account, order and contact information needed to process purchases, deliveries and customer support.</p><h3>How we use data</h3><p>Order history, vehicle preferences and contact details help us improve fitment recommendations and support. We do not sell personal data.</p><h3>Security</h3><p>We apply reasonable technical and organizational measures to protect account and payment-related information.</p>',
            ],
            'return_policy_page' => [
                'title' => 'Return Policy',
                'content' => '<h2>Return Policy — PartsHub</h2><p>If a spare part is unused, in original packaging and not a special-order item, you may request a return within the period shown at checkout or on the product page.</p><p>Installed, damaged or incorrect-fitment parts ordered without verifying compatibility may not qualify. Contact support with your order number for assistance.</p>',
            ],
            'support_policy_page' => [
                'title' => 'Support Policy',
                'content' => '<h2>Customer Support — PartsHub</h2><p>Our team helps with fitment questions, OEM lookups, order tracking and warranty claims. Provide your vehicle make/model/year and part number when contacting us for faster help.</p>',
            ],
            'seller_policy_page' => [
                'title' => 'Seller Policy',
                'content' => '<h2>Seller Policy — PartsHub</h2><p>Sellers must list accurate OEM/part numbers, condition, warranty and vehicle compatibility. Misleading fitment information may result in listing removal.</p>',
            ],
        ];

        foreach ($map as $type => $data) {
            $page = Page::where('type', $type)->first();
            if (!$page) {
                continue;
            }
            $page->title = $data['title'];
            $page->content = $data['content'];
            $page->save();
            if (method_exists($page, 'page_translations')) {
                DB::table('page_translations')->updateOrInsert(
                    ['page_id' => $page->id, 'lang' => env('DEFAULT_LANGUAGE', 'en')],
                    ['title' => $data['title'], 'content' => $data['content']]
                );
            }
        }
    }

    protected function createUploadFromFile(string $absolutePath, string $originalName, int $userId): ?Upload
    {
        if (!is_file($absolutePath)) {
            return null;
        }
        $ext = strtolower(pathinfo($absolutePath, PATHINFO_EXTENSION) ?: 'jpg');
        $basename = 'partshub_' . Str::slug(pathinfo($originalName, PATHINFO_FILENAME)) . '_' . Str::random(6) . '.' . $ext;
        $relative = 'uploads/all/' . $basename;
        $dest = public_path($relative);
        File::ensureDirectoryExists(dirname($dest));
        File::copy($absolutePath, $dest);

        $upload = new Upload();
        $upload->file_original_name = $originalName;
        $upload->file_name = $relative;
        $upload->user_id = $userId;
        $upload->extension = $ext;
        $upload->type = 'image';
        $upload->file_size = filesize($dest) ?: 0;
        $upload->save();

        return $upload;
    }

    protected function createLabeledPartImage(string $title, string $subtitle, string $accentHex = '#1d4ed8'): string
    {
        $w = 800;
        $h = 800;
        $im = imagecreatetruecolor($w, $h);
        $bg1 = imagecolorallocate($im, 18, 24, 38);
        $bg2 = imagecolorallocate($im, 30, 41, 59);
        imagefilledrectangle($im, 0, 0, $w, $h, $bg1);
        imagefilledrectangle($im, 40, 40, $w - 40, $h - 40, $bg2);

        $rgb = sscanf(ltrim($accentHex, '#'), '%02x%02x%02x');
        $accent = imagecolorallocate($im, $rgb[0], $rgb[1], $rgb[2]);
        $white = imagecolorallocate($im, 241, 245, 249);
        $muted = imagecolorallocate($im, 148, 163, 184);

        imagefilledrectangle($im, 40, 40, $w - 40, 48, $accent);
        imagefilledellipse($im, 400, 320, 260, 260, $accent);

        $font = 5;
        $label = $this->fitText($title, 28);
        $lines = explode("\n", wordwrap($label, 28, "\n", true));
        $y = 520;
        foreach ($lines as $line) {
            $tw = imagefontwidth($font) * strlen($line);
            imagestring($im, $font, (int) (($w - $tw) / 2), $y, $line, $white);
            $y += 22;
        }
        $sub = $this->fitText($subtitle, 36);
        $tw = imagefontwidth(3) * strlen($sub);
        imagestring($im, 3, (int) (($w - $tw) / 2), $y + 10, $sub, $muted);
        imagestring($im, 3, 60, 70, 'PartsHub', $white);

        $path = $this->uploadDir . '/gen_' . Str::random(10) . '.jpg';
        imagejpeg($im, $path, 90);
        imagedestroy($im);
        return $path;
    }

    protected function fitText(string $text, int $max): string
    {
        $text = trim(preg_replace('/\s+/', ' ', $text));
        if (strlen($text) <= $max) {
            return $text;
        }
        return substr($text, 0, $max - 1) . '…';
    }

    protected function importGeneratedHero(int $adminId): ?int
    {
        $candidates = [
            'C:\\Users\\SAT\\.cursor\\projects\\d-xampp-htdocs-Spare-Parts\\assets\\partshub-hero.jpg',
            base_path('../.cursor/projects/d-xampp-htdocs-Spare-Parts/assets/partshub-hero.jpg'),
        ];
        foreach ($candidates as $path) {
            if (is_file($path)) {
                $upload = $this->createUploadFromFile($path, 'PartsHub Hero Banner', $adminId);
                return $upload?->id;
            }
        }
        // Fallback generated banner
        $path = $this->createLabeledPartImage('Quality Auto Spare Parts', 'OEM · Aftermarket · Fitment Ready', '#0ea5e9');
        return $this->createUploadFromFile($path, 'PartsHub Hero Banner', $adminId)?->id;
    }

    protected function assignCategoryImages(int $adminId): array
    {
        $map = [
            'Engine & Engine Parts' => ['#f59e0b', 'cat-engine'],
            'Brake System' => ['#ef4444', 'cat-brakes'],
            'Electrical & Electronics' => ['#eab308', 'cat-electrical'],
            'Suspension & Steering' => ['#22c55e', 'cat-suspension'],
            'Transmission & Drivetrain' => ['#a855f7', null],
            'Cooling System' => ['#06b6d4', null],
            'Body & Exterior Parts' => ['#64748b', null],
            'Interior Accessories' => ['#94a3b8', null],
        ];

        $assetRoots = [
            'C:\\Users\\SAT\\.cursor\\projects\\d-xampp-htdocs-Spare-Parts\\assets',
        ];

        $ids = [];
        foreach ($map as $name => [$color, $assetKey]) {
            $cat = Category::where(function ($q) use ($name) {
                $q->where('slug', Str::slug($name))->orWhere('name', $name);
            })->first();
            if (!$cat) {
                continue;
            }

            $source = null;
            if ($assetKey) {
                foreach ($assetRoots as $root) {
                    foreach (['.jpg', '.png', '.webp'] as $ext) {
                        $try = $root . DIRECTORY_SEPARATOR . $assetKey . $ext;
                        if (is_file($try)) {
                            $source = $try;
                            break 2;
                        }
                    }
                }
            }
            if (!$source) {
                $source = $this->createLabeledPartImage($name, 'Spare Parts Category', $color);
            }

            $upload = $this->createUploadFromFile($source, $name . ' Category', $adminId);
            if ($upload) {
                $cat->banner = $upload->id;
                $cat->icon = $upload->id;
                $cat->cover_image = $upload->id;
                $cat->save();
                $ids[$name] = $upload->id;
            }
        }

        // Subcategories without images get parent-style labeled art
        Category::where('level', 1)->where(function ($q) {
            $q->whereNull('banner')->orWhere('banner', '')->orWhere('banner', 0);
        })->orderBy('id')->limit(80)->get()->each(function (Category $child) use ($adminId) {
            $path = $this->createLabeledPartImage($child->getTranslation('name') ?: $child->name, 'PartsHub', '#334155');
            $upload = $this->createUploadFromFile($path, $child->name . ' Icon', $adminId);
            if ($upload) {
                $child->banner = $upload->id;
                $child->icon = $upload->id;
                $child->save();
            }
        });

        return $ids;
    }

    protected function assignProductImages(int $adminId): void
    {
        $accents = ['#1d4ed8', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2'];
        Product::where('published', 1)->orderBy('id')->get()->each(function (Product $product, $index) use ($adminId, $accents) {
            $name = $product->getTranslation('name') ?: $product->name;
            $subtitle = trim(($product->oem_number ?: '') . ' · ' . ($product->part_number ?: 'SKU'));
            $path = $this->createLabeledPartImage($name, $subtitle ?: 'Auto Spare Part', $accents[$index % count($accents)]);
            $upload = $this->createUploadFromFile($path, $name, $adminId);
            if (!$upload) {
                return;
            }
            $product->thumbnail_img = $upload->id;
            $product->photos = (string) $upload->id;
            $product->meta_img = $upload->id;
            $product->save();
        });
    }

    protected function refreshBlogs(int $adminId): void
    {
        $category = BlogCategory::first();
        if (!$category) {
            $category = new BlogCategory();
            $category->category_name = 'Automotive Guides';
            $category->slug = 'automotive-guides';
            $category->save();
        } else {
            $category->category_name = 'Automotive Guides';
            $category->slug = $category->slug ?: 'automotive-guides';
            $category->save();
        }

        $posts = [
            [
                'slug' => 'how-to-choose-compatible-spare-parts',
                'title' => 'How to Choose Compatible Spare Parts for Your Vehicle',
                'short' => 'Use make, model, year and OEM numbers to avoid incorrect fitment.',
                'desc' => '<p>Start with your vehicle details — manufacturer, model, year and engine. Then confirm the OEM or part number on the product page before adding to cart.</p><p>PartsHub fitment tables and the vehicle selector help narrow results to compatible components only.</p>',
            ],
            [
                'slug' => 'oem-vs-aftermarket-parts-explained',
                'title' => 'OEM vs Aftermarket Parts: What Should You Buy?',
                'short' => 'Understand quality, warranty and value when picking spare parts.',
                'desc' => '<p>OEM parts match original specifications. Quality aftermarket brands can offer strong performance at a better price. Compare warranty text, brand reputation and fitment notes on each listing.</p>',
            ],
            [
                'slug' => 'brake-pads-replacement-checklist',
                'title' => 'Brake Pads Replacement Checklist for Safer Driving',
                'short' => 'Know the signs of wear and the parts you may need together.',
                'desc' => '<p>Squealing, longer stopping distance or dashboard warnings can indicate worn pads. Inspect discs, hardware and sensors when replacing pads, and verify axle position (front/rear) in the product specs.</p>',
            ],
            [
                'slug' => 'oil-filter-maintenance-guide',
                'title' => 'Oil Filter & Service Kit Guide for Everyday Maintenance',
                'short' => 'Keep engines healthy with the right filter and service intervals.',
                'desc' => '<p>Always match oil filter OEM numbers to your engine. Pair filters with the correct viscosity oil and replace crush washers where required. Browse Engine &amp; Engine Parts for common service items.</p>',
            ],
        ];

        // Unpublish non spare-parts blogs
        Blog::query()->update(['status' => 0, 'is_featured' => 0]);

        foreach ($posts as $i => $post) {
            $blog = Blog::withTrashed()->where('slug', $post['slug'])->first() ?: new Blog();
            if ($blog->trashed()) {
                $blog->restore();
            }
            $path = $this->createLabeledPartImage($post['title'], 'PartsHub Guides', '#0f766e');
            $upload = $this->createUploadFromFile($path, $post['title'], $adminId);

            $blog->category_id = $category->id;
            $blog->title = $post['title'];
            $blog->slug = $post['slug'];
            $blog->short_description = $post['short'];
            $blog->description = $post['desc'];
            $blog->banner = $upload?->id;
            $blog->meta_title = $post['title'] . ' | PartsHub';
            $blog->meta_description = $post['short'];
            $blog->meta_keywords = 'auto parts, spare parts, maintenance, PartsHub';
            $blog->status = 1;
            $blog->is_featured = $i < 2 ? 1 : 0;
            $blog->published_at = now()->subDays(4 - $i);
            $blog->author_id = $adminId;
            $blog->tags = 'spare parts,automotive,maintenance';
            $blog->save();
        }
    }

    protected function refreshGroupProducts(int $adminId): void
    {
        $kits = [
            [
                'name' => 'Toyota Corolla Service Kit',
                'description' => '<p>Essential service bundle with oil filter-focused maintenance picks. Ideal for scheduled servicing.</p>',
                'deal_type' => 'buy_3_get_1_free',
                'buy' => 3,
                'free' => 1,
            ],
            [
                'name' => 'Brake Job Essentials Pack',
                'description' => '<p>Bundle pad and related braking components for a complete axle service.</p>',
                'deal_type' => 'custom',
                'buy' => 2,
                'free' => 0,
            ],
            [
                'name' => 'Ignition Tune-Up Kit',
                'description' => '<p>Coils and spark-related parts grouped for a quicker tune-up checkout.</p>',
                'deal_type' => 'signature_polo_bundle',
                'buy' => 3,
                'free' => 0,
            ],
            [
                'name' => 'Cooling System Care Pack',
                'description' => '<p>Water pump and cooling-related components for temperature control maintenance.</p>',
                'deal_type' => 'custom',
                'buy' => 2,
                'free' => 0,
            ],
            [
                'name' => 'Filter Combo Value Pack',
                'description' => '<p>Oil, air and cabin-related filter picks for everyday maintenance value.</p>',
                'deal_type' => 'buy_3_get_1_free',
                'buy' => 3,
                'free' => 1,
            ],
            [
                'name' => 'Workshop Starter Bundle',
                'description' => '<p>A mixed spare-parts starter selection for independent workshops.</p>',
                'deal_type' => 'buy_5_get_2_free',
                'buy' => 5,
                'free' => 2,
            ],
        ];

        $productIds = Product::where('published', 1)->orderBy('id')->pluck('id')->values();
        if ($productIds->isEmpty()) {
            return;
        }

        $existing = GroupProduct::orderBy('id')->get();
        foreach ($kits as $i => $kit) {
            $group = $existing->get($i) ?: new GroupProduct();
            $path = $this->createLabeledPartImage($kit['name'], 'Service Kit Bundle', '#b45309');
            $upload = $this->createUploadFromFile($path, $kit['name'], $adminId);

            $group->name = $kit['name'];
            $group->description = $kit['description'];
            $group->slug = Str::slug($kit['name']) . '-' . ($group->id ?: Str::random(4));
            $group->thumbnail_img = $upload?->id;
            $group->deal_type = $kit['deal_type'];
            $group->buy_quantity = $kit['buy'];
            $group->free_quantity = $kit['free'];
            $group->random_free_products = false;
            $group->has_discount = false;
            $group->published = 1;
            $group->active = 1;
            $group->meta_title = $kit['name'] . ' | PartsHub';
            $group->meta_description = strip_tags($kit['description']);
            $group->save();

            // Rebuild simple slots from published products
            foreach ($group->slots as $oldSlot) {
                $oldSlot->slotItems()->delete();
            }
            $group->slots()->delete();
            $offset = 0;
            for ($s = 0; $s < $kit['buy']; $s++) {
                $slot = GroupProductSlot::create([
                    'group_product_id' => $group->id,
                    'name' => 'Part Slot ' . ($s + 1),
                    'is_free' => 0,
                    'discount_type' => 'none',
                    'discount_value' => 0,
                    'sort_order' => $s + 1,
                ]);
                $pid = $productIds[$offset % $productIds->count()];
                $offset++;
                GroupProductSlotItem::create([
                    'group_product_slot_id' => $slot->id,
                    'product_id' => $pid,
                    'sort_order' => 1,
                ]);
            }
            for ($s = 0; $s < $kit['free']; $s++) {
                $slot = GroupProductSlot::create([
                    'group_product_id' => $group->id,
                    'name' => 'Free Slot ' . ($s + 1),
                    'is_free' => 1,
                    'discount_type' => 'none',
                    'discount_value' => 0,
                    'sort_order' => $kit['buy'] + $s + 1,
                ]);
                $pid = $productIds[$offset % $productIds->count()];
                $offset++;
                GroupProductSlotItem::create([
                    'group_product_slot_id' => $slot->id,
                    'product_id' => $pid,
                    'sort_order' => 1,
                ]);
            }
        }
    }

    protected function attachHomepageBanners(?int $heroId, array $categoryUploads): void
    {
        if ($heroId) {
            $this->upsertSetting('home_banner1_images', (string) $heroId);
            $this->upsertSetting('home_banner1_links', '/search');
            $this->upsertSetting('home_banner1_images', (string) $heroId, 'en');
            $this->upsertSetting('metro_home_banner', (string) $heroId);
            $this->upsertSetting('about_us_image', (string) $heroId);
            $this->upsertSetting('about_us_image', (string) $heroId, 'en');
        }

        $bannerIds = array_values($categoryUploads);
        if (!empty($bannerIds)) {
            $this->upsertSetting('home_banner2_images', implode(',', array_slice($bannerIds, 0, 3)));
        }
    }
}
