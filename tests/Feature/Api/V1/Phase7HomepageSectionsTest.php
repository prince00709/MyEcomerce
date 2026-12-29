<?php

namespace Tests\Feature\Api\V1;

use App\Models\Category;
use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\GroupProductSlotItem;
use App\Models\HomepageSection;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use App\Models\WholesalePrice;
use App\Services\HomepageService;
use App\Services\ModuleManager;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase7HomepageSectionsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        ModuleManager::clearCache();
        HomepageService::clearCache();
    }

    protected function tearDown(): void
    {
        ModuleManager::clearCache();
        HomepageService::clearCache();
        parent::tearDown();
    }

    public function test_wholesale_and_group_homepage_sections_support_settings_reorder_sources_and_module_toggles(): void
    {
        $admin = User::where('user_type', 'admin')->firstOrFail();
        $catId = (int) Category::orderBy('id')->value('id');

        // Seed 1 featured wholesale product and 1 featured bundle inside transaction
        $wsProd = Product::create([
            'name' => 'Phase7 Wholesale Showcase Item',
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'slug' => 'p7-ws-' . Str::lower(Str::random(6)),
            'unit_price' => 200,
            'min_qty' => 1,
            'current_stock' => 100,
            'published' => 1,
            'approved' => 1,
            'featured' => 1,
            'wholesale_product' => 1,
            'colors' => '[]',
            'choice_options' => '[]',
            'attributes' => '[]',
        ]);
        $wsStock = ProductStock::create([
            'product_id' => $wsProd->id,
            'variant' => '',
            'sku' => 'P7WS-' . strtoupper(Str::random(5)),
            'price' => 200,
            'qty' => 100,
        ]);
        WholesalePrice::create([
            'product_stock_id' => $wsStock->id,
            'min_qty' => 10,
            'max_qty' => null,
            'price' => 150,
        ]);

        $bundle = GroupProduct::create([
            'name' => 'Phase7 Featured Bundle',
            'slug' => 'p7-bundle-' . Str::lower(Str::random(6)),
            'category_id' => $catId,
            'deal_type' => 'custom',
            'pricing_mode' => 'fixed',
            'bundle_price' => 170,
            'published' => true,
            'featured' => true,
            'active' => true,
        ]);
        $slot = GroupProductSlot::create([
            'group_product_id' => $bundle->id,
            'name' => 'Main',
            'min_qty' => 1,
            'max_qty' => 1,
            'is_required' => true,
            'is_free' => false,
            'sort_order' => 0,
        ]);
        GroupProductSlotItem::create([
            'group_product_slot_id' => $slot->id,
            'product_id' => $wsProd->id,
            'sort_order' => 0,
        ]);

        // 1. Admin homepage config ensures both sections exist and exposes hand-pick meta
        $adminCfg = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ecomercenext/homepage')
            ->assertOk();

        $sections = collect($adminCfg->json('data.sections'));
        $wsSec = $sections->firstWhere('key', 'wholesale_products');
        $gpSec = $sections->firstWhere('key', 'group_products');
        $this->assertNotNull($wsSec);
        $this->assertNotNull($gpSec);

        // 2. Edit title, subtitle, limit, source=hand_picked via existing admin endpoint
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/ecomercenext/homepage/sections/' . $wsSec['id'], [
                'title_en' => 'Custom Bulk Deals',
                'subtitle_en' => 'Hand-picked wholesale savings',
                'config' => [
                    'limit' => 4,
                    'source' => 'hand_picked',
                    'selected_ids' => [$wsProd->id],
                    'banner_image' => '/images/test-ws-banner.jpg',
                ],
            ])
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/ecomercenext/homepage/sections/' . $gpSec['id'], [
                'title_en' => 'Custom Value Bundles',
                'config' => [
                    'limit' => 4,
                    'source' => 'featured',
                ],
            ])
            ->assertOk();

        // 3. Reorder: place group_products BEFORE wholesale_products
        $allIds = $sections->pluck('id')->all();
        $reordered = array_values(array_diff($allIds, [$wsSec['id'], $gpSec['id']]));
        array_unshift($reordered, $gpSec['id'], $wsSec['id']);
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/ecomercenext/homepage/sections/reorder', ['order' => $reordered])
            ->assertOk();

        // 4. Storefront /homepage immediately reflects edits & order without rebuild
        $homeRes = $this->getJson('/api/v1/homepage')->assertOk();
        $homeSections = collect($homeRes->json('data.sections'));
        $gpHome = $homeSections->firstWhere('key', 'group_products');
        $wsHome = $homeSections->firstWhere('key', 'wholesale_products');

        $this->assertSame('Custom Value Bundles', $gpHome['title']);
        $this->assertSame('Custom Bulk Deals', $wsHome['title']);
        $this->assertLessThan($wsHome['sort_order'], $gpHome['sort_order']);
        $this->assertContains($wsProd->id, collect($wsHome['data']['products'])->pluck('id')->all());
        $this->assertContains($bundle->id, collect($gpHome['data']['bundles'])->pluck('id')->all());

        // 5. Turning modules OFF empties both sections automatically
        $this->assertTrue(ModuleManager::toggle('wholesale', false, $admin)['success']);
        $this->assertTrue(ModuleManager::toggle('products.groups', false, $admin)['success']);

        $homeOff = $this->getJson('/api/v1/homepage')->assertOk();
        $offSections = collect($homeOff->json('data.sections'));
        $this->assertEmpty($offSections->firstWhere('key', 'wholesale_products')['data']['products']);
        $this->assertEmpty($offSections->firstWhere('key', 'group_products')['data']['bundles']);

        // Restore modules ON
        $this->assertTrue(ModuleManager::toggle('wholesale', true, $admin)['success']);
        $this->assertTrue(ModuleManager::toggle('products.groups', true, $admin)['success']);

        // 6. Switching sections OFF removes them from /homepage
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/ecomercenext/homepage/sections/' . $wsSec['id'], ['is_enabled' => false])
            ->assertOk();
        $homeDisabled = $this->getJson('/api/v1/homepage')->assertOk();
        $this->assertNull(collect($homeDisabled->json('data.sections'))->firstWhere('key', 'wholesale_products'));
    }
}
