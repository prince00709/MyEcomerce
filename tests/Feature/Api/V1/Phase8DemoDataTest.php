<?php

namespace Tests\Feature\Api\V1;

use App\Models\Category;
use App\Models\GroupProduct;
use App\Models\Product;
use App\Models\Upload;
use App\Models\User;
use App\Services\GroupProductService;
use Database\Seeders\DemoWholesaleAndGroupProductsSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class Phase8DemoDataTest extends TestCase
{
    use DatabaseTransactions;

    public function test_demo_seeder_is_idempotent_respects_real_categories_and_populates_catalog_and_homepage(): void
    {
        // Snapshot real category discounts BEFORE running seeder (Correction #13)
        $realCategoryDiscountsBefore = Category::where('is_demo', 0)
            ->orderBy('id')
            ->get(['id', 'discount', 'wholesale_discount'])
            ->mapWithKeys(fn ($c) => [$c->id => [(float) $c->discount, (float) $c->wholesale_discount]])
            ->all();

        $seeder = new DemoWholesaleAndGroupProductsSeeder();
        $seeder->run();

        $firstCounts = [
            'categories' => Category::where('is_demo', 1)->count(),
            'products' => Product::where('is_demo', 1)->count(),
            'bundles' => GroupProduct::where('is_demo', 1)->count(),
            'uploads' => Upload::where('is_demo', 1)->count(),
        ];

        $this->assertSame(2, $firstCounts['categories']);
        $this->assertSame(6, $firstCounts['products']);
        $this->assertSame(4, $firstCounts['bundles']);
        $this->assertSame(10, $firstCounts['uploads']);

        // Run a SECOND time — must be strictly idempotent (zero duplicates)
        $seeder->run();

        $this->assertSame(2, Category::where('is_demo', 1)->count());
        $this->assertSame(6, Product::where('is_demo', 1)->count());
        $this->assertSame(4, GroupProduct::where('is_demo', 1)->count());
        $this->assertSame(10, Upload::where('is_demo', 1)->count());

        // Correction #13: real categories untouched
        $realCategoryDiscountsAfter = Category::where('is_demo', 0)
            ->orderBy('id')
            ->get(['id', 'discount', 'wholesale_discount'])
            ->mapWithKeys(fn ($c) => [$c->id => [(float) $c->discount, (float) $c->wholesale_discount]])
            ->all();
        $this->assertSame($realCategoryDiscountsBefore, $realCategoryDiscountsAfter);

        // Verify all 10 generated PNGs exist on disk
        foreach (Upload::where('is_demo', 1)->get() as $upload) {
            $this->assertTrue(
                File::exists(public_path($upload->file_name)),
                "Expected demo image on disk: {$upload->file_name}"
            );
        }

        // Verify all 4 bundles pass preview with positive real_savings and no costs_more_warning
        $groupService = app(GroupProductService::class);
        $demoBundles = GroupProduct::with(['slots.slotItems.product.stocks', 'slots.slotItems.product.taxes'])
            ->where('is_demo', 1)
            ->get();

        foreach ($demoBundles as $bundle) {
            $preview = $groupService->defaultPreview($bundle);
            $this->assertGreaterThan(0, $preview['real_savings'], "Bundle {$bundle->slug} should have real_savings > 0");
            $this->assertFalse($preview['costs_more_warning'], "Bundle {$bundle->slug} should not warn costs_more");
            $this->assertTrue($preview['in_stock'], "Bundle {$bundle->slug} should be in stock");
        }

        // Verify Wholesale Listing API shows all 6 demo wholesale products
        $wsRes = $this->getJson('/api/v1/products/search?wholesale=1&per_page=50');
        $wsRes->assertOk();
        $wsSlugs = collect($wsRes->json('data'))->pluck('slug')->all();
        foreach ([
            'demo-ws-usb-c-gan-charger',
            'demo-ws-anc-headset',
            'demo-ws-cotton-tshirt',
            'demo-ws-thermal-tumbler',
            'demo-ws-smart-led-lamp',
            'demo-ws-nvme-ssd-1tb',
        ] as $slug) {
            $this->assertContains($slug, $wsSlugs);
        }

        // Verify Bundles Listing API shows all 4 demo bundles
        $bRes = $this->getJson('/api/v1/bundles?per_page=20');
        $bRes->assertOk();
        $bSlugs = collect($bRes->json('data'))->pluck('slug')->all();
        foreach ([
            'demo-bundle-creator-desk-pro',
            'demo-bundle-smart-home-kit',
            'demo-bundle-buy3-get1-essentials',
            'demo-bundle-b2b-office-fixed',
        ] as $slug) {
            $this->assertContains($slug, $bSlugs);
        }

        // Verify Homepage API populates both wholesale_products and group_products sections
        $homeRes = $this->getJson('/api/v1/homepage');
        $homeRes->assertOk();
        $sections = collect($homeRes->json('data.sections'))->keyBy('key');
        $this->assertTrue($sections->has('wholesale_products'));
        $this->assertTrue($sections->has('group_products'));
        $this->assertNotEmpty($sections['wholesale_products']['data']['products'] ?? []);
        $this->assertNotEmpty($sections['group_products']['data']['bundles'] ?? []);

        // Verify a demo bundle can be added to cart and checked out end-to-end
        $customer = User::create([
            'name' => 'Phase8 Demo Buyer',
            'email' => 'phase8-buyer-' . uniqid() . '@example.test',
            'password' => bcrypt('secret123'),
            'user_type' => 'customer',
            'email_verified_at' => now(),
        ]);
        $fixedBundle = GroupProduct::with('slots.slotItems.product.stocks')
            ->where('slug', 'demo-bundle-b2b-office-fixed')
            ->firstOrFail();

        $selections = [];
        foreach ($fixedBundle->slots as $slot) {
            $firstItem = $slot->slotItems->first();
            $firstStock = $firstItem->product->stocks->first();
            $selections[] = [
                'slot_id' => $slot->id,
                'product_id' => $firstItem->product_id,
                'variation' => $firstStock ? $firstStock->variant : '',
                'qty' => $slot->min_qty,
            ];
        }

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/bundles', [
                'bundle_id' => $fixedBundle->id,
                'bundle_qty' => 1,
                'selections' => $selections,
            ])
            ->assertCreated();

        $checkoutRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', [
                'payment_option' => 'cash_on_delivery',
                'shipping_address' => [
                    'name' => 'Demo Buyer',
                    'email' => $customer->email ?? 'demo@example.com',
                    'phone' => '+8801700000000',
                    'address' => '123 Demo Avenue',
                    'city' => 'Dhaka',
                    'country' => 'Bangladesh',
                    'postal_code' => '1205',
                ],
                'idempotency_key' => 'phase8-demo-bundle-' . uniqid(),
            ]);
        $checkoutRes->assertCreated();

        // Verify cleanup() removes all demo rows cleanly
        $removed = DemoWholesaleAndGroupProductsSeeder::cleanup();
        $this->assertSame(4, $removed['bundles_removed']);
        $this->assertSame(6, $removed['products_removed']);
        $this->assertSame(2, $removed['categories_removed']);
        $this->assertSame(0, Product::where('is_demo', 1)->count());
        $this->assertSame(0, GroupProduct::where('is_demo', 1)->count());
    }
}
