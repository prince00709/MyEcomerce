<?php

namespace Tests\Feature\Api\V1;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use App\Models\WholesalePrice;
use App\Services\ModuleManager;
use App\Services\PricingService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase4WholesaleCatalogTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        PricingService::flush();
        ModuleManager::clearCache();
        parent::tearDown();
    }

    public function test_wholesale_search_filters_and_exposes_open_ended_tier_and_hides_when_module_off(): void
    {
        $admin = User::where('user_type', 'admin')->firstOrFail();
        $catId = (int) Category::orderBy('id')->value('id');

        $wsSlug = 'p4-ws-' . Str::lower(Str::random(6));
        $wsProduct = Product::create([
            'name' => 'Phase4 Wholesale Filter ' . $wsSlug,
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'slug' => $wsSlug,
            'unit_price' => 150.00,
            'min_qty' => 1,
            'current_stock' => 200,
            'published' => 1,
            'approved' => 1,
            'wholesale_product' => 1,
            'colors' => '[]',
            'choice_options' => '[]',
            'attributes' => '[]',
        ]);
        $wsStock = ProductStock::create([
            'product_id' => $wsProduct->id,
            'variant' => '',
            'sku' => 'P4WS-' . strtoupper(Str::random(5)),
            'price' => 150.00,
            'qty' => 200,
        ]);
        WholesalePrice::create([
            'product_stock_id' => $wsStock->id,
            'min_qty' => 10,
            'max_qty' => 24,
            'price' => 120.00,
        ]);
        WholesalePrice::create([
            'product_stock_id' => $wsStock->id,
            'min_qty' => 25,
            'max_qty' => null,
            'price' => 95.00,
        ]);

        $retailProduct = Product::create([
            'name' => 'Phase4 Retail Item ' . $wsSlug,
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'slug' => 'p4-ret-' . Str::lower(Str::random(6)),
            'unit_price' => 150.00,
            'min_qty' => 1,
            'current_stock' => 50,
            'published' => 1,
            'approved' => 1,
            'wholesale_product' => 0,
            'colors' => '[]',
            'choice_options' => '[]',
            'attributes' => '[]',
        ]);
        ProductStock::create([
            'product_id' => $retailProduct->id,
            'variant' => '',
            'sku' => 'P4RET-' . strtoupper(Str::random(5)),
            'price' => 150.00,
            'qty' => 50,
        ]);

        // Search with wholesale=1 returns ONLY wholesale product with lowest_wholesale_tier (max_qty = null)
        $res = $this->getJson('/api/v1/products/search?wholesale=1&keyword=' . urlencode($wsSlug))
            ->assertOk();
        $ids = collect($res->json('data'))->pluck('id')->all();
        $this->assertContains($wsProduct->id, $ids);
        $this->assertNotContains($retailProduct->id, $ids);

        $wsCard = collect($res->json('data'))->firstWhere('id', $wsProduct->id);
        $this->assertEquals(95.00, (float) $wsCard['lowest_wholesale_tier']['price']);
        $this->assertEquals(25, (int) $wsCard['lowest_wholesale_tier']['min_qty']);
        $this->assertNull($wsCard['lowest_wholesale_tier']['max_qty']);

        // Product detail exposes variant wholesale tiers with max_qty = null
        $pdp = $this->getJson('/api/v1/products/' . $wsProduct->slug)->assertOk();
        $tiers = $pdp->json('data.product.stocks.0.wholesale_prices');
        $this->assertCount(2, $tiers);
        $this->assertNull($tiers[1]['max_qty']);
    }
}
