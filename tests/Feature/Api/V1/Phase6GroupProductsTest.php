<?php

namespace Tests\Feature\Api\V1;

use App\Models\Category;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use App\Services\ModuleManager;
use App\Services\PricingService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase6GroupProductsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        ModuleManager::clearCache();
        PricingService::flush();
    }

    protected function tearDown(): void
    {
        ModuleManager::clearCache();
        PricingService::flush();
        parent::tearDown();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function createCustomer(): User
    {
        $u = new User();
        $u->name = 'Phase6 Buyer ' . Str::random(5);
        $u->email = 'phase6_' . Str::random(8) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = 'customer';
        $u->email_verified_at = now();
        $u->save();
        return $u->fresh();
    }

    private function createItem(User $owner, string $label, float $price, int $qty = 10): array
    {
        $catId = (int) Category::orderBy('id')->value('id');
        $prod = Product::create([
            'name' => $label . ' ' . Str::random(4),
            'added_by' => $owner->user_type === 'seller' ? 'seller' : 'admin',
            'user_id' => $owner->id,
            'category_id' => $catId,
            'slug' => 'p6-' . Str::lower(Str::random(8)),
            'unit_price' => $price,
            'discount' => 0,
            'min_qty' => 1,
            'current_stock' => $qty,
            'stock_tracking' => 1,
            'published' => 1,
            'approved' => 1,
            'cash_on_delivery' => 1,
            'shipping_type' => 'free',
            'shipping_cost' => 0,
            'tax_exempt' => 1,
            'colors' => '[]',
            'choice_options' => '[]',
            'attributes' => '[]',
        ]);
        $stock = ProductStock::create([
            'product_id' => $prod->id,
            'variant' => 'Default',
            'sku' => 'P6-' . strtoupper(Str::random(6)),
            'price' => $price,
            'qty' => $qty,
            'reserved_qty' => 0,
        ]);
        return [$prod, $stock];
    }

    public function test_bundle_validation_rules_for_fixed_price_free_slots_and_sellers(): void
    {
        $admin = $this->admin();
        $seller = new User();
        $seller->name = 'Phase6 Seller';
        $seller->email = 'p6seller_' . Str::random(6) . '@example.test';
        $seller->password = Hash::make('Secret123!');
        $seller->user_type = 'seller';
        $seller->save();

        [$adminItem] = $this->createItem($admin, 'InHouse Item', 100);
        [$sellerItem] = $this->createItem($seller, 'Seller Item', 80);

        // Correction #10: Fixed-price bundle with min_qty != max_qty MUST fail 422
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/group-products', [
                'name' => 'Bad Fixed Bundle',
                'pricing_mode' => 'fixed',
                'bundle_price' => 150,
                'slots' => [
                    ['name' => 'Slot 1', 'min_qty' => 1, 'max_qty' => 2, 'is_required' => true, 'items' => [['product_id' => $adminItem->id]]],
                ],
            ])
            ->assertStatus(422);

        // Business decision: mixing in-house and seller items MUST fail 422
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/group-products', [
                'name' => 'Mixed Seller Bundle',
                'pricing_mode' => 'sum_slots',
                'slots' => [
                    ['name' => 'Slot A', 'min_qty' => 1, 'max_qty' => 1, 'is_required' => true, 'items' => [['product_id' => $adminItem->id]]],
                    ['name' => 'Slot B', 'min_qty' => 1, 'max_qty' => 1, 'is_required' => true, 'items' => [['product_id' => $sellerItem->id]]],
                ],
            ])
            ->assertStatus(422);

        // Warning when fixed bundle costs more than buying items separately
        $expensiveRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/group-products', [
                'name' => 'Overpriced Fixed Bundle',
                'pricing_mode' => 'fixed',
                'bundle_price' => 150,
                'slots' => [
                    ['name' => 'Main', 'min_qty' => 1, 'max_qty' => 1, 'is_required' => true, 'items' => [['product_id' => $adminItem->id]]],
                ],
            ])
            ->assertCreated();
        $this->assertTrue((bool) $expensiveRes->json('data.costs_more_warning'));
    }

    public function test_bundle_create_buy_stock_deduct_cancel_restock_coupon_block_and_module_toggle(): void
    {
        $admin = $this->admin();
        $buyer = $this->createCustomer();
        [$mainProd, $mainStock] = $this->createItem($admin, 'Headphones Pro', 200, qty: 10);
        [$giftProd, $giftStock] = $this->createItem($admin, 'Carrying Case', 50, qty: 8);

        // Create a valid Buy 1 Get 1 Free-slot bundle (free slot has its own allowed list: only giftProd!)
        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/group-products', [
                'name' => 'Audio Starter Bundle',
                'pricing_mode' => 'sum_slots',
                'has_discount' => true,
                'discount_type' => 'fixed',
                'discount_amount' => 20,
                'published' => true,
                'featured' => true,
                'slots' => [
                    [
                        'name' => 'Main Device',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'is_free' => false,
                        'items' => [['product_id' => $mainProd->id]],
                    ],
                    [
                        'name' => 'Free Gift',
                        'min_qty' => 1,
                        'max_qty' => 1,
                        'is_required' => true,
                        'is_free' => true,
                        'items' => [['product_id' => $giftProd->id]],
                    ],
                ],
            ])
            ->assertCreated();

        $bundleId = (int) $createRes->json('data.id');
        $bundleSlug = (string) $createRes->json('data.slug');
        $slotMainId = (int) $createRes->json('data.slots.0.id');
        $slotGiftId = (int) $createRes->json('data.slots.1.id');

        // Storefront listing & detail show bundle total = 180 (200 - 20 + 0), standalone = 250, real savings = 70
        $listRes = $this->getJson('/api/v1/bundles')->assertOk();
        $card = collect($listRes->json('data'))->firstWhere('id', $bundleId);
        $this->assertNotNull($card);
        $this->assertEquals(180.00, (float) $card['price']);
        $this->assertEquals(250.00, (float) $card['standalone_total']);
        $this->assertEquals(70.00, (float) $card['real_savings']);

        // Correction #11: trying to put mainProd (costly item) into the free slot MUST fail 422!
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/bundles', [
                'bundle_id' => $bundleId,
                'selections' => [
                    ['slot_id' => $slotMainId, 'product_id' => $mainProd->id, 'qty' => 1],
                    ['slot_id' => $slotGiftId, 'product_id' => $mainProd->id, 'qty' => 1],
                ],
            ])
            ->assertStatus(422);

        // Add valid bundle to cart
        $cartAdd = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/bundles', [
                'bundle_id' => $bundleId,
                'selections' => [
                    ['slot_id' => $slotMainId, 'product_id' => $mainProd->id, 'qty' => 1],
                    ['slot_id' => $slotGiftId, 'product_id' => $giftProd->id, 'qty' => 1],
                ],
            ])
            ->assertCreated();
        $this->assertEquals(180.00, (float) $cartAdd->json('data.cart.summary.subtotal'));

        // Business decision: coupons NOT allowed on bundle lines
        $code = 'P6NO' . strtoupper(Str::random(4));
        Coupon::create([
            'user_id' => $admin->id,
            'type' => 'cart_base',
            'code' => $code,
            'details' => json_encode(['min_buy' => 10, 'max_discount' => 100]),
            'discount' => 10,
            'discount_type' => 'percent',
            'start_date' => time() - 3600,
            'end_date' => time() + 86400,
            'status' => 1,
        ]);
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/coupon', ['code' => $code])
            ->assertStatus(422);

        // Checkout => deducts stock for BOTH items (main: 10->9, gift: 8->7), saves combo_id
        $orderRes = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', [
                'payment_option' => 'cash_on_delivery',
                'shipping_address' => [
                    'name' => 'Bundle Buyer',
                    'email' => $buyer->email,
                    'phone' => '01700000000',
                    'address' => '10 Bundle Lane',
                ],
            ])
            ->assertCreated();

        $order = Order::with('orderDetails')->where('code', $orderRes->json('data.order_codes.0'))->firstOrFail();
        $this->assertEquals(180.00, round((float) $order->orderDetails->sum('price'), 2));
        $this->assertEquals(
            round(180.00 + (float) $order->orderDetails->sum('shipping_cost'), 2),
            round((float) $order->grand_total, 2)
        );
        $this->assertEquals(9, (int) $mainStock->fresh()->qty);
        $this->assertEquals(7, (int) $giftStock->fresh()->qty);
        $this->assertEquals(2, OrderDetail::where('order_id', $order->id)->where('combo_id', $bundleId)->count());

        // Cancel order => restores BOTH items' stock (main: 9->10, gift: 7->8)
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/customer/orders/' . $order->id . '/cancel')
            ->assertOk();
        $this->assertEquals(10, (int) $mainStock->fresh()->qty);
        $this->assertEquals(8, (int) $giftStock->fresh()->qty);

        // Module toggle: turning products.groups OFF blocks /bundles and /admin/group-products, keeps existing order readable
        $this->assertTrue(ModuleManager::toggle('products.groups', false, $admin)['success']);
        $this->getJson('/api/v1/bundles')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/group-products')->assertStatus(403);
        $this->actingAs($buyer, 'sanctum')->getJson('/api/v1/customer/orders/' . $order->id)->assertOk();

        // Turn back ON => bundle still intact
        $this->assertTrue(ModuleManager::toggle('products.groups', true, $admin)['success']);
        $this->getJson('/api/v1/bundles/' . $bundleSlug)->assertOk();
    }
}
