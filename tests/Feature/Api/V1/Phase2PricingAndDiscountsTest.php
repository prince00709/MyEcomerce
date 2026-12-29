<?php

namespace Tests\Feature\Api\V1;

use App\Http\Resources\V2\ProductWholesaleResource;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\CustomerGroup;
use App\Models\FlashDeal;
use App\Models\FlashDealProduct;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\Tax;
use App\Models\User;
use App\Models\WholesalePrice;
use App\Services\ModuleManager;
use App\Services\PricingService;
use App\Services\TaxCalculator;
use App\Utility\CartUtility;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase2PricingAndDiscountsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        PricingService::flush();
        TaxCalculator::flush();
        ModuleManager::clearCache();
    }

    protected function tearDown(): void
    {
        PricingService::flush();
        TaxCalculator::flush();
        ModuleManager::clearCache();
        Cache::forget('business_settings');
        $GLOBALS['__reset_business_settings_memo'] = true;
        parent::tearDown();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function createCustomer(?CustomerGroup $group = null): User
    {
        $u = new User();
        $u->name = 'Phase2 Customer ' . Str::random(5);
        $u->email = 'phase2_' . Str::random(8) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = 'customer';
        $u->email_verified_at = now();
        if ($group) {
            $u->account_type = 'business';
            $u->customer_group_id = $group->id;
            $u->b2b_status = 'approved';
        }
        $u->save();
        return $u->fresh();
    }

    private function createCategory(array $attrs = []): Category
    {
        $cat = new Category();
        $cat->name = $attrs['name'] ?? ('Phase2 Cat ' . Str::random(5));
        $cat->slug = 'phase2-cat-' . Str::lower(Str::random(8));
        $cat->parent_id = $attrs['parent_id'] ?? 0;
        $cat->level = $attrs['level'] ?? 0;
        $cat->order_level = 0;
        $cat->commision_rate = 0;
        $cat->digital = 0;
        $cat->discount = $attrs['discount'] ?? 0;
        $cat->discount_type = $attrs['discount_type'] ?? 'percent';
        $cat->discount_start_date = $attrs['discount_start_date'] ?? null;
        $cat->discount_end_date = $attrs['discount_end_date'] ?? null;
        $cat->wholesale_discount = $attrs['wholesale_discount'] ?? 0;
        $cat->wholesale_discount_type = $attrs['wholesale_discount_type'] ?? 'percent';
        $cat->wholesale_discount_start_date = $attrs['wholesale_discount_start_date'] ?? null;
        $cat->wholesale_discount_end_date = $attrs['wholesale_discount_end_date'] ?? null;
        $cat->apply_to_subcategories = $attrs['apply_to_subcategories'] ?? 1;
        $cat->apply_to_seller_products = $attrs['apply_to_seller_products'] ?? 1;
        $cat->save();
        PricingService::flush();
        return $cat;
    }

    private function createProduct(User $owner, Category $category, array $attrs = []): array
    {
        $slug = 'phase2-prod-' . Str::lower(Str::random(8));
        $sku = 'P2SKU-' . strtoupper(Str::random(6));

        $product = new Product();
        $product->name = $attrs['name'] ?? ('Phase2 Item ' . $sku);
        $product->added_by = $owner->user_type === 'seller' ? 'seller' : 'admin';
        $product->user_id = $owner->id;
        $product->category_id = $category->id;
        $product->slug = $slug;
        $product->unit_price = $attrs['unit_price'] ?? 200.00;
        $product->discount = $attrs['discount'] ?? 0;
        $product->discount_type = $attrs['discount_type'] ?? 'percent';
        $product->discount_start_date = $attrs['discount_start_date'] ?? null;
        $product->discount_end_date = $attrs['discount_end_date'] ?? null;
        $product->min_qty = $attrs['min_qty'] ?? 1;
        $product->current_stock = $attrs['qty'] ?? 100;
        $product->published = 1;
        $product->approved = 1;
        $product->wholesale_product = $attrs['wholesale_product'] ?? 0;
        $product->cash_on_delivery = 1;
        $product->shipping_type = 'free';
        $product->shipping_cost = 0;
        $product->tax_exempt = $attrs['tax_exempt'] ?? 1;
        $product->colors = '[]';
        $product->choice_options = '[]';
        $product->attributes = '[]';
        $product->save();

        $stock = ProductStock::create([
            'product_id' => $product->id,
            'variant' => '',
            'sku' => $sku,
            'price' => $attrs['unit_price'] ?? 200.00,
            'qty' => $attrs['qty'] ?? 100,
        ]);

        foreach ($attrs['tiers'] ?? [] as $tier) {
            WholesalePrice::create([
                'product_stock_id' => $stock->id,
                'min_qty' => $tier['min_qty'],
                'max_qty' => $tier['max_qty'],
                'price' => $tier['price'],
            ]);
        }

        PricingService::flush();

        return [$product->fresh(['stocks.wholesalePrices', 'taxes']), $stock->fresh(['wholesalePrices']), $sku];
    }

    public function test_same_item_shows_identical_price_across_catalog_pdp_cart_checkout_pos_and_saved_order(): void
    {
        $admin = $this->admin();
        $customer = $this->createCustomer();

        // 15% retail category discount on a 200.00 product => expected 170.00 everywhere
        $cat = $this->createCategory(['discount' => 15, 'discount_type' => 'percent']);
        [$product, $stock, $sku] = $this->createProduct($admin, $cat, [
            'unit_price' => 200.00,
            'discount' => 0,
            'tax_exempt' => 1,
        ]);

        $expectedUnit = 170.00;
        $expectedLineQty2 = 340.00;

        // 1. Catalog (/api/v1/products/search)
        $catalogRes = $this->getJson('/api/v1/products/search?q=' . urlencode($sku))
            ->assertOk();
        $catalogItem = collect($catalogRes->json('data'))->firstWhere('id', $product->id);
        $this->assertNotNull($catalogItem, 'Product not returned by catalog search');
        $this->assertEquals($expectedUnit, (float) $catalogItem['price']);

        // 2. Product Page (/api/v1/products/{slug} & /variant-price)
        $pdpRes = $this->getJson('/api/v1/products/' . $product->slug)
            ->assertOk();
        $this->assertEquals($expectedUnit, (float) $pdpRes->json('data.product.price'));
        $this->assertEquals($expectedUnit, (float) $pdpRes->json('data.product.stocks.0.price'));

        $variantPriceRes = $this->postJson('/api/v1/products/' . $product->slug . '/variant-price', [
            'variant' => '',
            'quantity' => 2,
        ])->assertOk();
        $this->assertEquals($expectedUnit, (float) $variantPriceRes->json('data.unit_price'));
        $this->assertEquals($expectedLineQty2, (float) $variantPriceRes->json('data.total_price'));

        // 3. Cart (/api/v1/cart/items & /api/v1/cart)
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $product->id,
                'variation' => '',
                'quantity' => 2,
            ])
            ->assertCreated();

        $cartRes = $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/cart')
            ->assertOk();
        $cartItem = collect($cartRes->json('data.items'))->firstWhere('product_id', $product->id);
        $this->assertNotNull($cartItem);
        $this->assertEquals($expectedUnit, (float) $cartItem['unit_price']);
        $this->assertEquals($expectedLineQty2, (float) $cartItem['line_total']);

        // 4. Checkout summary & Place Order
        $summaryRes = $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/checkout/summary')
            ->assertOk();
        $this->assertEquals($expectedUnit, (float) $summaryRes->json('data.cart.items.0.unit_price'));
        $this->assertEquals($expectedLineQty2, (float) $summaryRes->json('data.cart.summary.subtotal'));

        $orderRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', [
                'payment_option' => 'cash_on_delivery',
                'shipping_address' => [
                    'name' => 'Test Buyer',
                    'email' => $customer->email,
                    'phone' => '01700000000',
                    'address' => '123 Test St',
                    'country' => 'Bangladesh',
                    'city' => 'Dhaka',
                ],
            ])
            ->assertCreated();

        $orderCode = $orderRes->json('data.order_codes.0');
        $savedOrder = Order::where('code', $orderCode)->firstOrFail();
        $savedDetail = OrderDetail::where('order_id', $savedOrder->id)
            ->where('product_id', $product->id)
            ->firstOrFail();
        $this->assertEquals($expectedLineQty2, (float) $savedDetail->price);

        // 5. Seller/Admin POS Products & POS Saved Order
        $posProductsRes = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/seller/pos/products?search=' . urlencode($sku))
            ->assertOk();
        $posProduct = collect($posProductsRes->json('data.products'))->firstWhere('id', $product->id);
        $this->assertNotNull($posProduct);
        $this->assertEquals($expectedUnit, (float) $posProduct['unit_price']);

        $posOrderRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/seller/pos/orders', [
                'customer_name' => 'Walk-in Buyer',
                'payment_type' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'variant' => '', 'qty' => 2],
                ],
            ])
            ->assertCreated();

        $posOrderId = (int) $posOrderRes->json('data.id');
        $posDetail = OrderDetail::where('order_id', $posOrderId)
            ->where('product_id', $product->id)
            ->firstOrFail();
        $this->assertEquals($expectedLineQty2, (float) $posDetail->price);
    }

    public function test_non_stacking_priority_and_zero_discount_flash_deal_does_not_override(): void
    {
        $admin = $this->admin();
        $cat = $this->createCategory(['discount' => 10, 'discount_type' => 'percent']);
        [$product, $stock] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 20,
            'discount_type' => 'percent',
        ]);

        // Active flash deal with 0 discount must NOT override product (20%) or category (10%)
        $deal = new FlashDeal();
        $deal->title = 'Zero Disc Test ' . Str::random(4);
        $deal->slug = 'zero-disc-' . Str::lower(Str::random(6));
        $deal->start_date = time() - 3600;
        $deal->end_date = time() + 86400;
        $deal->status = 1;
        $deal->save();

        $fdp = FlashDealProduct::create([
            'flash_deal_id' => $deal->id,
            'product_id' => $product->id,
            'discount' => 0,
            'discount_type' => 'percent',
        ]);

        PricingService::flush();
        $r1 = PricingService::resolve($product, $stock, 1, null);
        $this->assertSame('product', $r1['discount_source']);
        $this->assertEquals(80.00, $r1['unit_price']);

        // Flash deal with 30% discount wins cleanly without stacking (NOT 30% + 20% + 10%)
        $fdp->discount = 30;
        $fdp->save();
        PricingService::flush();
        $r2 = PricingService::resolve($product, $stock, 1, null);
        $this->assertSame('flash_deal', $r2['discount_source']);
        $this->assertEquals(70.00, $r2['unit_price']);

        // When flash deal is 0 AND product discount is 0, category 10% wins
        $fdp->discount = 0;
        $fdp->save();
        $product->discount = 0;
        $product->save();
        PricingService::flush();
        $r3 = PricingService::resolve($product->fresh(), $stock, 1, null);
        $this->assertSame('category_retail', $r3['discount_source']);
        $this->assertEquals(90.00, $r3['unit_price']);
    }

    public function test_category_discount_endpoint_is_non_destructive_and_supports_retail_and_wholesale(): void
    {
        $admin = $this->admin();
        $cat = $this->createCategory();
        [$wsProduct, $wsStock] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 0,
            'wholesale_product' => 1,
            'tiers' => [
                ['min_qty' => 10, 'max_qty' => null, 'price' => 80.00],
            ],
        ]);
        [$customProduct] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 25,
            'discount_type' => 'percent',
        ]);

        // Set 12% retail + 5% wholesale category discounts via admin API
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/categories/discounts', [
                'category_id' => $cat->id,
                'discount' => 12,
                'discount_type' => 'percent',
                'wholesale_discount' => 5,
                'wholesale_discount_type' => 'percent',
                'apply_to_subcategories' => true,
                'apply_to_seller_products' => true,
            ])
            ->assertOk();

        // Products' own discount columns MUST remain untouched (non-destructive)
        $this->assertEquals(0.0, (float) $wsProduct->fresh()->discount);
        $this->assertEquals(25.0, (float) $customProduct->fresh()->discount);

        PricingService::flush();

        // Below wholesale min_qty (qty=5): retail price 100 - 12% retail category discount = 88.00
        $retailRes = PricingService::resolve($wsProduct->fresh(['stocks.wholesalePrices']), $wsStock->fresh(['wholesalePrices']), 5, null);
        $this->assertFalse($retailRes['is_wholesale_tier']);
        $this->assertSame('category_retail', $retailRes['discount_source']);
        $this->assertEquals(88.00, $retailRes['unit_price']);

        // Meeting wholesale min_qty (qty=15): wholesale tier 80 - 5% wholesale category discount = 76.00
        $wsRes = PricingService::resolve($wsProduct->fresh(['stocks.wholesalePrices']), $wsStock->fresh(['wholesalePrices']), 15, null);
        $this->assertTrue($wsRes['is_wholesale_tier']);
        $this->assertSame('category_wholesale', $wsRes['discount_source']);
        $this->assertEquals(76.00, $wsRes['unit_price']);
    }

    public function test_wholesale_max_qty_null_works_everywhere_including_v2_and_legacy_helpers(): void
    {
        $admin = $this->admin();
        $cat = $this->createCategory();
        [$product, $stock] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 0,
            'wholesale_product' => 1,
            'qty' => 1000,
            'tiers' => [
                ['min_qty' => 5, 'max_qty' => 19, 'price' => 80.00],
                ['min_qty' => 20, 'max_qty' => null, 'price' => 65.00],
            ],
        ]);

        // 1. PricingService
        $p25 = PricingService::resolve($product, $stock, 25, null);
        $this->assertTrue($p25['is_wholesale_tier']);
        $this->assertEquals(65.00, $p25['unit_price']);
        $this->assertNull($p25['matched_tier']['max_qty']);

        $p500 = PricingService::resolve($product, $stock, 500, null);
        $this->assertEquals(65.00, $p500['unit_price']);

        // 2. Legacy CartUtility::get_price
        $this->assertEquals(65.00, (float) CartUtility::get_price($product, $stock, 25));
        $this->assertEquals(65.00, (float) CartUtility::get_price($product, $stock, 500));

        // 3. Legacy Helpers::cart_product_price
        $helperPrice = cart_product_price(['variation' => '', 'quantity' => 25], $product, false, false);
        $this->assertEquals(65.00, (float) $helperPrice);

        // 4. V2 ProductWholesaleResource preserves null (not cast to 0)
        $openTier = $stock->wholesalePrices->firstWhere('min_qty', 20);
        $resourceArr = (new ProductWholesaleResource($openTier))->toArray(request());
        $this->assertNull($resourceArr['max_qty']);

        // 5. V2 variant/price endpoint
        config(['app.system_key' => 'phase2-test-key']);
        $v2Res = $this->withHeaders(['System-Key' => 'phase2-test-key'])
            ->postJson('/api/v2/products/variant/price', [
                'slug' => $product->slug,
                'quantity' => 25,
            ])
            ->assertOk();
        $this->assertTrue((bool) $v2Res->json('result'));
        $this->assertStringContainsString('1,625', (string) $v2Res->json('data.price'));
    }

    public function test_b2b_group_discount_applies_after_item_discount_on_retail_only(): void
    {
        $admin = $this->admin();
        $group = CustomerGroup::create([
            'name' => 'Phase2 B2B Gold ' . Str::random(4),
            'slug' => 'p2-b2b-' . Str::lower(Str::random(6)),
            'discount_percent' => 10,
            'min_order_amount' => 0,
            'status' => 1,
        ]);
        $b2bUser = $this->createCustomer($group);

        $cat = $this->createCategory();
        [$product, $stock] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 20,
            'discount_type' => 'percent',
            'wholesale_product' => 1,
            'tiers' => [
                ['min_qty' => 10, 'max_qty' => null, 'price' => 70.00],
            ],
        ]);

        // Retail qty (2): 100 - 20% = 80, then - 10% B2B = 72.00
        $retail = PricingService::resolve($product, $stock, 2, $b2bUser);
        $this->assertFalse($retail['is_wholesale_tier']);
        $this->assertEquals(10.0, $retail['b2b_discount_percent']);
        $this->assertEquals(8.0, $retail['b2b_discount_amount']);
        $this->assertEquals(72.00, $retail['unit_price']);

        // Matched wholesale tier qty (12): 70 - 20% = 56.00, B2B MUST NOT apply
        $ws = PricingService::resolve($product, $stock, 12, $b2bUser);
        $this->assertTrue($ws['is_wholesale_tier']);
        $this->assertEquals(0.0, $ws['b2b_discount_percent']);
        $this->assertEquals(0.0, $ws['b2b_discount_amount']);
        $this->assertEquals(56.00, $ws['unit_price']);
    }

    public function test_coupons_apply_to_retail_lines_only_and_revalidate_on_cart_changes(): void
    {
        $admin = $this->admin();
        $customer = $this->createCustomer();
        $cat = $this->createCategory();

        [$retailProd] = $this->createProduct($admin, $cat, ['unit_price' => 100.00, 'discount' => 0]);
        [$wsProd] = $this->createProduct($admin, $cat, [
            'unit_price' => 100.00,
            'discount' => 0,
            'wholesale_product' => 1,
            'tiers' => [
                ['min_qty' => 5, 'max_qty' => null, 'price' => 60.00],
            ],
        ]);

        $couponCode = 'P2RETAIL' . strtoupper(Str::random(4));
        Coupon::create([
            'user_id' => $admin->id,
            'type' => 'cart_base',
            'code' => $couponCode,
            'details' => json_encode(['min_buy' => 100, 'max_discount' => 500]),
            'discount' => 20,
            'discount_type' => 'percent',
            'start_date' => time() - 3600,
            'end_date' => time() + 86400,
            'status' => 1,
        ]);

        // Add retail (2 x 100 = 200) and wholesale-tier (5 x 60 = 300)
        $rAdd = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $retailProd->id, 'quantity' => 2])
            ->assertCreated();
        $retailCartId = collect($rAdd->json('data.items'))->firstWhere('product_id', $retailProd->id)['id'];

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $wsProd->id, 'quantity' => 5])
            ->assertCreated();

        // Apply 20% coupon => must discount ONLY the 200 retail subtotal (= 40.00), NOT 20% of 500 (= 100.00)
        $applyRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/coupon', ['code' => $couponCode])
            ->assertOk();
        $this->assertEquals(40.00, (float) $applyRes->json('data.summary.discount'));

        // Remove retail item => wholesale-only cart must auto-invalidate the coupon
        $afterRemove = $this->actingAs($customer, 'sanctum')
            ->deleteJson('/api/v1/cart/items/' . $retailCartId)
            ->assertOk();
        $this->assertEquals(0.00, (float) $afterRemove->json('data.summary.discount'));
        $this->assertNull($afterRemove->json('data.coupon_code'));

        // Attempting to apply coupon directly to wholesale-only cart returns 422
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/coupon', ['code' => $couponCode])
            ->assertStatus(422);

        // Min-buy anti-exploit: add 2 x 100 (= 200) with min_buy=150 coupon, then reduce qty to 1 (= 100)
        $minCoupon = 'P2MIN' . strtoupper(Str::random(4));
        Coupon::create([
            'user_id' => $admin->id,
            'type' => 'cart_base',
            'code' => $minCoupon,
            'details' => json_encode(['min_buy' => 150, 'max_discount' => 500]),
            'discount' => 10,
            'discount_type' => 'percent',
            'start_date' => time() - 3600,
            'end_date' => time() + 86400,
            'status' => 1,
        ]);

        $rAdd2 = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $retailProd->id, 'quantity' => 2])
            ->assertCreated();
        $retailCartId2 = collect($rAdd2->json('data.items'))->firstWhere('product_id', $retailProd->id)['id'];

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/coupon', ['code' => $minCoupon])
            ->assertOk()
            ->assertJsonPath('data.summary.discount', 20);

        $reduced = $this->actingAs($customer, 'sanctum')
            ->patchJson('/api/v1/cart/items/' . $retailCartId2, ['quantity' => 1])
            ->assertOk();
        $this->assertEquals(0.0, (float) $reduced->json('data.summary.discount'));
        $this->assertNull($reduced->json('data.coupon_code'));
    }

    public function test_mixed_inclusive_percent_and_flat_product_tax_does_not_double_charge(): void
    {
        $admin = $this->admin();
        $cat = $this->createCategory();
        [$product] = $this->createProduct($admin, $cat, [
            'unit_price' => 115.00,
            'tax_exempt' => 0,
        ]);

        // Set global tax to inclusive inside this transaction
        DB::table('business_settings')->updateOrInsert(['type' => 'tax_enabled'], ['value' => '1']);
        DB::table('business_settings')->updateOrInsert(['type' => 'tax_included_in_price'], ['value' => '1']);
        DB::table('business_settings')->updateOrInsert(['type' => 'vat_percentage'], ['value' => '15']);
        DB::table('business_settings')->updateOrInsert(['type' => 'tax_label'], ['value' => 'VAT']);
        Cache::forget('business_settings');
        $GLOBALS['__reset_business_settings_memo'] = true;
        TaxCalculator::flush();

        $taxDef = Tax::first() ?? Tax::create(['name' => 'VAT', 'tax_status' => 1]);
        // Mixed product taxes: 15% inclusive percent + 5.00 flat fee
        ProductTax::create([
            'product_id' => $product->id,
            'tax_id' => $taxDef->id,
            'tax' => 15.00,
            'tax_type' => 'percent',
        ]);
        ProductTax::create([
            'product_id' => $product->id,
            'tax_id' => $taxDef->id,
            'tax' => 5.00,
            'tax_type' => 'amount',
        ]);

        $res = TaxCalculator::unitTax($product->fresh(['taxes']), 115.00);

        // Inclusive 15% of 115 = 15.00 (already in price), flat 5.00 is payable on top (NOT 20.00 payable!)
        $this->assertEquals(5.00, (float) $res['tax_payable']);
        $this->assertEquals(15.00, (float) $res['tax_included_amount']);
        $this->assertEquals(20.00, (float) $res['tax']);
    }

    public function test_admin_flash_deals_endpoint_warns_about_active_zero_discount_entries(): void
    {
        $admin = $this->admin();

        $res = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/flash-deals')
            ->assertOk();

        $deals = collect($res->json('data.deals'));
        $warningDeals = $deals->where('has_zero_discount_warning', true);

        $this->assertGreaterThanOrEqual(2, (int) $res->json('data.zero_discount_warning_deals_count'));
        $this->assertGreaterThanOrEqual(8, (int) $res->json('data.zero_discount_warning_items_count'));
        $this->assertGreaterThanOrEqual(2, $warningDeals->count());

        $firstWarningDeal = $warningDeals->first();
        $this->assertGreaterThan(0, (int) $firstWarningDeal['zero_discount_count']);
        $this->assertTrue(collect($firstWarningDeal['products'])->contains('has_zero_discount', true));
    }
}
