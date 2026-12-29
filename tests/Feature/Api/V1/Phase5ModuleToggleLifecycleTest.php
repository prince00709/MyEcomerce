<?php

namespace Tests\Feature\Api\V1;

use App\Models\Cart;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use App\Services\ModuleManager;
use App\Services\PricingService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase5ModuleToggleLifecycleTest extends TestCase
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
        $u->name = 'Phase5 Customer ' . Str::random(5);
        $u->email = 'phase5_' . Str::random(8) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = 'customer';
        $u->email_verified_at = now();
        $u->save();
        return $u->fresh();
    }

    public function test_orders_module_off_blocks_new_orders_and_pos_while_keeping_existing_orders_and_callbacks_open(): void
    {
        $admin = $this->admin();
        $customer = $this->createCustomer();
        $product = Product::where('published', 1)->where('user_id', $admin->id)->firstOrFail();

        // Turn `orders` module OFF
        $res = ModuleManager::toggle('orders', false, $admin);
        $this->assertTrue($res['success']);

        // New cart add, checkout, and POS orders MUST be blocked with 403
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', ['payment_option' => 'cash_on_delivery'])
            ->assertStatus(403);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/seller/pos/orders', [
                'customer_name' => 'Walk-in',
                'payment_type' => 'cash',
                'items' => [['product_id' => $product->id, 'qty' => 1]],
            ])
            ->assertStatus(403);

        // Existing orders remain viewable by admin and customer, and cart DELETE remains open!
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/orders')
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/customer/orders')
            ->assertOk();

        $cart = Cart::create([
            'user_id' => $customer->id,
            'owner_id' => $admin->id,
            'product_id' => $product->id,
            'variation' => '',
            'price' => 50,
            'quantity' => 1,
        ]);
        $this->actingAs($customer, 'sanctum')
            ->deleteJson('/api/v1/cart/items/' . $cart->id)
            ->assertOk();

        // Payment callback stays open (redirects, never 403 MODULE_DISABLED)
        $cb = $this->get('/api/v1/payments/callback/stripe?outcome=cancel');
        $this->assertNotEquals(403, $cb->getStatusCode());

        // Turn `orders` module back ON cleanly
        $restore = ModuleManager::toggle('orders', true, $admin);
        $this->assertTrue($restore['success']);
        $this->assertTrue(ModuleManager::isEnabled('orders'));
    }

    public function test_wholesale_module_off_hides_wholesale_immediately_and_flags_existing_cart(): void
    {
        $admin = $this->admin();
        $customer = $this->createCustomer();
        $catId = (int) Category::orderBy('id')->value('id');
        $slug = 'p5-ws-' . Str::lower(Str::random(6));

        $wsProd = Product::create([
            'name' => 'Phase5 Wholesale ' . $slug,
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'slug' => $slug,
            'unit_price' => 100,
            'min_qty' => 1,
            'current_stock' => 20,
            'published' => 1,
            'approved' => 1,
            'wholesale_product' => 1,
            'colors' => '[]',
            'choice_options' => '[]',
            'attributes' => '[]',
        ]);
        ProductStock::create([
            'product_id' => $wsProd->id,
            'variant' => '',
            'sku' => 'P5WS-' . strtoupper(Str::random(5)),
            'price' => 100,
            'qty' => 20,
        ]);

        // Add wholesale item to cart while wholesale is ON
        $addRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $wsProd->id, 'quantity' => 1])
            ->assertCreated();
        $cartId = collect($addRes->json('data.items'))->firstWhere('product_id', $wsProd->id)['id'];

        // Turn `wholesale` OFF => search hides it immediately (no 24h cache lag!)
        $this->assertTrue(ModuleManager::toggle('wholesale', false, $admin)['success']);

        $searchRes = $this->getJson('/api/v1/products/search?keyword=' . urlencode($slug))->assertOk();
        $this->assertEmpty($searchRes->json('data'));

        // Cart flags item unavailable, checkout rejects 422, removal succeeds
        $cartRes = $this->actingAs($customer, 'sanctum')->getJson('/api/v1/cart')->assertOk();
        $item = collect($cartRes->json('data.items'))->firstWhere('product_id', $wsProd->id);
        $this->assertNotEmpty($item['unavailable_reason']);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', [
                'payment_option' => 'cash_on_delivery',
                'shipping_address' => [
                    'name' => 'Buyer',
                    'phone' => '01700000000',
                    'address' => '123 St',
                ],
            ])
            ->assertStatus(422);

        $this->actingAs($customer, 'sanctum')
            ->deleteJson('/api/v1/cart/items/' . $cartId)
            ->assertOk();

        // Turn `wholesale` back ON => product reappears with zero data loss
        $this->assertTrue(ModuleManager::toggle('wholesale', true, $admin)['success']);
        $searchAfter = $this->getJson('/api/v1/products/search?keyword=' . urlencode($slug))->assertOk();
        $this->assertCount(1, $searchAfter->json('data'));
    }

    public function test_attributes_module_off_preserves_existing_variants_on_edit(): void
    {
        $admin = $this->admin();
        $catId = (int) Category::orderBy('id')->value('id');

        $product = Product::create([
            'name' => 'Phase5 Variant Product',
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'slug' => 'p5-var-' . Str::lower(Str::random(6)),
            'unit_price' => 120,
            'min_qty' => 1,
            'current_stock' => 25,
            'published' => 1,
            'approved' => 1,
            'variant_product' => 1,
            'colors' => json_encode(['#FF0000']),
            'choice_options' => json_encode([]),
            'attributes' => json_encode([]),
        ]);
        $s1 = ProductStock::create(['product_id' => $product->id, 'variant' => 'Red', 'sku' => 'P5-R', 'price' => 120, 'qty' => 10]);
        $s2 = ProductStock::create(['product_id' => $product->id, 'variant' => 'Blue', 'sku' => 'P5-B', 'price' => 130, 'qty' => 15]);

        // Disable catalog.attributes
        $this->assertTrue(ModuleManager::toggle('catalog.attributes', false, $admin)['success']);

        // Attributes endpoint is blocked
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/attributes')->assertStatus(403);

        // Editing product while catalog.attributes is OFF keeps both variants and their IDs untouched!
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/products/' . $product->id, [
                'name' => 'Phase5 Variant Product Renamed',
                'category_id' => $catId,
                'unit_price' => 125,
                'variants' => [],
            ])
            ->assertOk();

        $remainingIds = ProductStock::where('product_id', $product->id)->pluck('id')->sort()->values()->all();
        $this->assertSame([$s1->id, $s2->id], $remainingIds);

        // Re-enable catalog.attributes cleanly
        $this->assertTrue(ModuleManager::toggle('catalog.attributes', true, $admin)['success']);
    }

    public function test_every_commerce_module_toggles_off_and_on_without_errors_or_data_loss(): void
    {
        $admin = $this->admin();
        $beforeProducts = Product::count();
        $beforeStocks = ProductStock::count();
        $beforeOrders = Order::count();

        $modules = [
            'products.stock',
            'catalog.categories',
            'catalog.brands',
            'catalog.attributes',
            'catalog.bulk_tools',
            'catalog.reviews',
            'catalog.wishlist',
            'catalog.compare',
            'wholesale',
            'coupons',
            'flash_deals',
            'pos',
            'sellers',
        ];

        foreach ($modules as $key) {
            $off = ModuleManager::toggle($key, false, $admin);
            $this->assertTrue($off['success'], "Failed turning {$key} OFF: " . ($off['message'] ?? ''));
            $this->assertFalse(ModuleManager::isEnabled($key), "{$key} should be disabled");

            $on = ModuleManager::toggle($key, true, $admin);
            $this->assertTrue($on['success'], "Failed turning {$key} ON: " . ($on['message'] ?? ''));
            $this->assertTrue(ModuleManager::isEnabled($key), "{$key} should be re-enabled");
        }

        $this->assertSame($beforeProducts, Product::count());
        $this->assertSame($beforeStocks, ProductStock::count());
        $this->assertSame($beforeOrders, Order::count());
    }
}
