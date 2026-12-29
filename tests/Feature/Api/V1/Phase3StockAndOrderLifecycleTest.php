<?php

namespace Tests\Feature\Api\V1;

use App\Models\Cart;
use App\Models\Category;
use App\Models\CombinedOrder;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\StockReservation;
use App\Models\User;
use App\Services\ModuleManager;
use App\Services\PaymentGatewayService;
use App\Services\PricingService;
use App\Services\StockService;
use App\Services\TaxCalculator;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase3StockAndOrderLifecycleTest extends TestCase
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

    private function createCustomer(): User
    {
        $u = new User();
        $u->name = 'Phase3 Buyer ' . Str::random(5);
        $u->email = 'phase3_' . Str::random(8) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = 'customer';
        $u->email_verified_at = now();
        $u->balance = 0;
        $u->save();
        return $u->fresh();
    }

    private function createTrackedProduct(User $owner, int $qty = 10, int $threshold = 2, bool $tracking = true): array
    {
        $catId = (int) Category::orderBy('id')->value('id');
        $sku = 'P3SKU-' . strtoupper(Str::random(6));

        $product = new Product();
        $product->name = 'Phase3 Item ' . $sku;
        $product->added_by = 'admin';
        $product->user_id = $owner->id;
        $product->category_id = $catId;
        $product->slug = 'phase3-item-' . Str::lower(Str::random(8));
        $product->unit_price = 100.00;
        $product->discount = 0;
        $product->discount_type = 'percent';
        $product->min_qty = 1;
        $product->current_stock = $qty;
        $product->low_stock_quantity = $threshold;
        $product->stock_tracking = $tracking ? 1 : 0;
        $product->published = 1;
        $product->approved = 1;
        $product->cash_on_delivery = 1;
        $product->shipping_type = 'free';
        $product->shipping_cost = 0;
        $product->tax_exempt = 1;
        $product->colors = '[]';
        $product->choice_options = '[]';
        $product->attributes = '[]';
        $product->save();

        $stock = ProductStock::create([
            'product_id' => $product->id,
            'variant' => 'Standard',
            'sku' => $sku,
            'price' => 100.00,
            'qty' => $qty,
            'reserved_qty' => 0,
            'low_stock_threshold' => $threshold,
        ]);

        return [$product->fresh(['stocks']), $stock->fresh()];
    }

    private function checkoutPayload(User $customer, string $paymentOption = 'cash_on_delivery', ?string $idempotencyKey = null): array
    {
        $payload = [
            'payment_option' => $paymentOption,
            'shipping_address' => [
                'name' => $customer->name,
                'email' => $customer->email,
                'phone' => '01700000000',
                'address' => '42 Inventory Ave',
                'country' => 'Bangladesh',
                'city' => 'Dhaka',
            ],
        ];
        if ($idempotencyKey !== null) {
            $payload['idempotency_key'] = $idempotencyKey;
        }
        return $payload;
    }

    public function test_simultaneous_orders_cannot_oversell_and_deduct_atomically(): void
    {
        $admin = $this->admin();
        $buyerA = $this->createCustomer();
        $buyerB = $this->createCustomer();
        [$product, $stock] = $this->createTrackedProduct($admin, qty: 3, threshold: 1);

        // Both buyers add qty=2 to cart while stock=3
        $this->actingAs($buyerA, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'variation' => 'Standard', 'quantity' => 2])
            ->assertCreated();
        $this->actingAs($buyerB, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'variation' => 'Standard', 'quantity' => 2])
            ->assertCreated();

        // Buyer A checks out first => succeeds, qty becomes 1, stock_deducted=1
        $resA = $this->actingAs($buyerA, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($buyerA))
            ->assertCreated();
        $orderA = Order::where('code', $resA->json('data.order_codes.0'))->firstOrFail();
        $detailA = OrderDetail::where('order_id', $orderA->id)->firstOrFail();

        $this->assertEquals(1, (int) $stock->fresh()->qty);
        $this->assertEquals(1, (int) $product->fresh()->current_stock);
        $this->assertTrue((bool) $detailA->stock_deducted);

        // Buyer B checks out for qty=2 => rejected 422, cannot oversell!
        $this->actingAs($buyerB, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($buyerB))
            ->assertStatus(422);

        $this->assertEquals(1, (int) $stock->fresh()->qty);
    }

    public function test_online_reservation_guards_admin_pos_and_releases_on_failure_and_expiry(): void
    {
        $admin = $this->admin();
        $buyer = $this->createCustomer();
        $otherBuyer = $this->createCustomer();
        [$product, $stock] = $this->createTrackedProduct($admin, qty: 5, threshold: 1);

        $stockService = app(StockService::class);
        $gateways = app(PaymentGatewayService::class);

        // Create a pending online order with reservation of 3 units
        $combined = CombinedOrder::create([
            'user_id' => $buyer->id,
            'shipping_address' => '{}',
            'grand_total' => 300.00,
        ]);
        $order = new Order();
        $order->combined_order_id = $combined->id;
        $order->user_id = $buyer->id;
        $order->seller_id = $admin->id;
        $order->shipping_type = 'home_delivery';
        $order->payment_type = 'stripe';
        $order->payment_status = 'unpaid';
        $order->delivery_status = 'pending';
        $order->code = 'P3-RES-' . strtoupper(Str::random(5));
        $order->date = time();
        $order->grand_total = 300.00;
        $order->save();

        $detail = OrderDetail::create([
            'order_id' => $order->id,
            'seller_id' => $admin->id,
            'product_id' => $product->id,
            'variation' => 'Standard',
            'price' => 300.00,
            'tax' => 0,
            'quantity' => 3,
            'payment_status' => 'unpaid',
            'delivery_status' => 'pending',
        ]);

        // Put item in buyer's cart to confirm cart stays intact during failed payment
        Cart::create([
            'user_id' => $buyer->id,
            'owner_id' => $admin->id,
            'product_id' => $product->id,
            'variation' => 'Standard',
            'price' => 100.00,
            'quantity' => 3,
        ]);

        $res = $stockService->reserveForOrderDetail($order, $detail, $product, $stock, 3, 30, $buyer->id, null);
        $this->assertNotNull($res);
        $this->assertEquals(5, (int) $stock->fresh()->qty);
        $this->assertEquals(3, (int) $stock->fresh()->reserved_qty);
        $this->assertEquals(2, $stockService->availableQty($stock->fresh()));

        // Correction #7: Admin adjust cannot reduce qty below reserved_qty (3)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products/stock/' . $product->id . '/adjust', [
                'mode' => 'set',
                'quantity' => 2,
                'reason' => 'Try reducing below reserved',
                'variant_id' => $stock->id,
            ])
            ->assertStatus(422);

        // Correction #7: POS cannot sell 3 when only 2 available
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/seller/pos/orders', [
                'customer_name' => 'Walk-in',
                'payment_type' => 'cash',
                'items' => [['product_id' => $product->id, 'variant' => 'Standard', 'qty' => 3]],
            ])
            ->assertStatus(422);

        // Another buyer cannot checkout qty=3 while 3 are reserved
        Cart::create([
            'user_id' => $otherBuyer->id,
            'owner_id' => $admin->id,
            'product_id' => $product->id,
            'variation' => 'Standard',
            'price' => 100.00,
            'quantity' => 3,
        ]);
        $this->actingAs($otherBuyer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($otherBuyer))
            ->assertStatus(422);

        // Simulate failed payment callback => reservation released, cart stays intact!
        $gateways->markCombinedOrderFailed($combined->id, 'stripe', ['reason' => 'card_declined']);
        $this->assertEquals(0, (int) $stock->fresh()->reserved_qty);
        $this->assertEquals(5, (int) $stock->fresh()->qty);
        $this->assertSame('failed', $order->fresh()->payment_status);
        $this->assertSame('cancelled', $order->fresh()->delivery_status);
        $this->assertEquals(1, Cart::where('user_id', $buyer->id)->count());

        // Now test scheduled expiry command
        $order2 = $order->replicate();
        $order2->code = 'P3-EXP-' . strtoupper(Str::random(5));
        $order2->payment_status = 'unpaid';
        $order2->delivery_status = 'pending';
        $order2->save();
        $detail2 = $detail->replicate();
        $detail2->order_id = $order2->id;
        $detail2->delivery_status = 'pending';
        $detail2->save();

        $res2 = $stockService->reserveForOrderDetail($order2, $detail2, $product, $stock->fresh(), 4, 30, $buyer->id, null);
        StockReservation::whereKey($res2->id)->update(['expires_at' => now()->subMinutes(5)]);
        $this->assertEquals(4, (int) $stock->fresh()->reserved_qty);

        Artisan::call('orders:release-expired-reservations');

        $this->assertEquals(0, (int) $stock->fresh()->reserved_qty);
        $this->assertSame('expired', $res2->fresh()->status);
        $this->assertSame('cancelled', $order2->fresh()->delivery_status);
    }

    public function test_late_payment_after_expiry_keeps_paid_and_flags_stock_issue(): void
    {
        $admin = $this->admin();
        $buyer = $this->createCustomer();
        [$product, $stock] = $this->createTrackedProduct($admin, qty: 4, threshold: 1);

        $stockService = app(StockService::class);
        $gateways = app(PaymentGatewayService::class);

        $combined = CombinedOrder::create([
            'user_id' => $buyer->id,
            'shipping_address' => '{}',
            'grand_total' => 400.00,
        ]);
        $order = new Order();
        $order->combined_order_id = $combined->id;
        $order->user_id = $buyer->id;
        $order->seller_id = $admin->id;
        $order->shipping_type = 'home_delivery';
        $order->payment_type = 'stripe';
        $order->payment_status = 'unpaid';
        $order->delivery_status = 'pending';
        $order->code = 'P3-LATE-' . strtoupper(Str::random(5));
        $order->date = time();
        $order->grand_total = 400.00;
        $order->save();

        $detail = OrderDetail::create([
            'order_id' => $order->id,
            'seller_id' => $admin->id,
            'product_id' => $product->id,
            'variation' => 'Standard',
            'price' => 400.00,
            'tax' => 0,
            'quantity' => 4,
            'payment_status' => 'unpaid',
            'delivery_status' => 'pending',
        ]);

        // Reserve 4, expire it, then deplete stock to 0 via admin adjustment
        $res = $stockService->reserveForOrderDetail($order, $detail, $product, $stock, 4, 30, $buyer->id, null);
        StockReservation::whereKey($res->id)->update(['expires_at' => now()->subMinutes(5)]);
        $stockService->releaseExpiredReservations();

        $stockService->applyVariant($product, $stock->id, 'set', 0, 'set', 'Sold elsewhere', null, $admin, 'admin');
        $this->assertEquals(0, (int) $stock->fresh()->qty);

        // Late webhook arrives and confirms payment => Correction #6: payment_status stays 'paid', stock_issue_flag = 1
        $gateways->markCombinedOrderPaid($combined->id, 'stripe', ['tx' => 'late_123']);

        $freshOrder = $order->fresh();
        $this->assertSame('paid', $freshOrder->payment_status);
        $this->assertTrue((bool) $freshOrder->stock_issue_flag);
        $this->assertNotEmpty($freshOrder->stock_issue_note);
        $this->assertEquals(0, (int) $stock->fresh()->qty);
    }

    public function test_cancellation_restocks_only_when_stock_deducted_and_is_idempotent(): void
    {
        $admin = $this->admin();
        $buyer = $this->createCustomer();
        [$trackedProd, $trackedStock] = $this->createTrackedProduct($admin, qty: 10, threshold: 2, tracking: true);
        [$untrackedProd, $untrackedStock] = $this->createTrackedProduct($admin, qty: 10, threshold: 2, tracking: false);

        // Order A (tracked => stock_deducted = 1, qty goes 10 -> 7)
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $trackedProd->id, 'variation' => 'Standard', 'quantity' => 3])
            ->assertCreated();
        $resA = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($buyer))
            ->assertCreated();
        $orderA = Order::where('code', $resA->json('data.order_codes.0'))->firstOrFail();
        $detailA = OrderDetail::where('order_id', $orderA->id)->firstOrFail();
        $this->assertEquals(7, (int) $trackedStock->fresh()->qty);
        $this->assertTrue((bool) $detailA->stock_deducted);

        // Turn stock tracking OFF on trackedProd, then cancel Order A => MUST still restock because stock_deducted=1!
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products/stock/' . $trackedProd->id . '/tracking', ['target' => false])
            ->assertOk();

        $this->assertTrue(product_restock($detailA, 'pending'));
        $this->assertEquals(10, (int) $trackedStock->fresh()->qty);

        // Calling restock a second time MUST be a strict no-op (unique (type, reference) guard)
        $this->assertFalse(product_restock($detailA, 'pending'));
        $this->assertEquals(10, (int) $trackedStock->fresh()->qty);

        // Re-enabling stock tracking returns recount warning (Correction #4)
        $reEnableRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products/stock/' . $trackedProd->id . '/tracking', ['target' => true])
            ->assertOk();
        $this->assertNotEmpty($reEnableRes->json('data.warning'));

        // Order B (untracked => stock_deducted = 0, qty stays 10)
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $untrackedProd->id, 'variation' => 'Standard', 'quantity' => 3])
            ->assertCreated();
        $resB = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($buyer))
            ->assertCreated();
        $orderB = Order::where('code', $resB->json('data.order_codes.0'))->firstOrFail();
        $detailB = OrderDetail::where('order_id', $orderB->id)->firstOrFail();
        $this->assertFalse((bool) $detailB->stock_deducted);
        $this->assertEquals(10, (int) $untrackedStock->fresh()->qty);

        // Turn stock tracking ON, then cancel Order B => MUST NOT restock because stock_deducted=0!
        $untrackedProd->stock_tracking = 1;
        $untrackedProd->save();
        $this->assertFalse(product_restock($detailB, 'pending'));
        $this->assertEquals(10, (int) $untrackedStock->fresh()->qty);
    }

    public function test_partial_returns_and_refund_approval_restock_and_credit_wallet(): void
    {
        $admin = $this->admin();
        $buyer = $this->createCustomer();
        [$product, $stock] = $this->createTrackedProduct($admin, qty: 10, threshold: 2);

        // Buy 3 units (300.00 total) => stock goes 10 -> 7
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'variation' => 'Standard', 'quantity' => 3])
            ->assertCreated();
        $orderRes = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/checkout/place-order', $this->checkoutPayload($buyer))
            ->assertCreated();
        $order = Order::where('code', $orderRes->json('data.order_codes.0'))->firstOrFail();
        $detail = OrderDetail::where('order_id', $order->id)->firstOrFail();
        $this->assertEquals(7, (int) $stock->fresh()->qty);

        // Partial Return #1: 1 unit (100.00)
        $r1 = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/customer/refunds', [
                'order_detail_id' => $detail->id,
                'return_quantity' => 1,
                'reason' => 'One unit arrived damaged',
            ])
            ->assertCreated();
        $refundId1 = (int) $r1->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/refunds/' . $refundId1 . '/status', [
                'action' => 'approve',
                'restock_items' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.restocked', true);

        $this->assertEquals(8, (int) $stock->fresh()->qty);
        $this->assertEquals(1, (int) $detail->fresh()->returned_qty);
        $this->assertEquals(100.00, (float) $buyer->fresh()->balance);

        // Partial Return #2: remaining 2 units (200.00)
        $r2 = $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/customer/refunds', [
                'order_detail_id' => $detail->id,
                'return_quantity' => 2,
                'reason' => 'Returning remaining two units',
            ])
            ->assertCreated();
        $refundId2 = (int) $r2->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/refunds/' . $refundId2 . '/status', [
                'action' => 'approve',
                'restock_items' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.restocked', true);

        $this->assertEquals(10, (int) $stock->fresh()->qty);
        $this->assertEquals(3, (int) $detail->fresh()->returned_qty);
        $this->assertEquals(300.00, (float) $buyer->fresh()->balance);

        // 3rd return attempt rejected (no units left)
        $this->actingAs($buyer, 'sanctum')
            ->postJson('/api/v1/customer/refunds', [
                'order_detail_id' => $detail->id,
                'return_quantity' => 1,
                'reason' => 'Duplicate return attempt',
            ])
            ->assertStatus(422);
    }

    public function test_low_stock_alert_deduplicates_at_threshold_and_resets_after_restock(): void
    {
        $admin = $this->admin();
        [$product, $stock] = $this->createTrackedProduct($admin, qty: 6, threshold: 3);
        $stockService = app(StockService::class);

        $beforeCount = DB::table('notifications')
            ->where('type', 'App\\Notifications\\LowStockDetected')
            ->where('notifiable_id', $admin->id)
            ->count();

        // Drop qty from 6 -> 2 (<= threshold 3): fires 1 alert
        $stockService->applyVariant($product, $stock->id, 'adjust', -4, 'adjust_out', 'Damaged stock', null, $admin, 'admin');
        $afterFirst = DB::table('notifications')
            ->where('type', 'App\\Notifications\\LowStockDetected')
            ->where('notifiable_id', $admin->id)
            ->count();
        $this->assertEquals($beforeCount + 1, $afterFirst);
        $this->assertNotNull($stock->fresh()->low_stock_alerted_at);

        // Drop qty from 2 -> 1 (still <= 3): deduplicated, no second alert
        $stockService->applyVariant($product, $stock->id, 'adjust', -1, 'adjust_out', 'Audit correction', null, $admin, 'admin');
        $afterSecond = DB::table('notifications')
            ->where('type', 'App\\Notifications\\LowStockDetected')
            ->where('notifiable_id', $admin->id)
            ->count();
        $this->assertEquals($beforeCount + 1, $afterSecond);

        // Restock +5 (qty 6 > 3): resets low_stock_alerted_at
        $stockService->applyVariant($product, $stock->id, 'adjust', 5, 'adjust_in', 'Supplier shipment', null, $admin, 'admin');
        $this->assertNull($stock->fresh()->low_stock_alerted_at);
    }
}
