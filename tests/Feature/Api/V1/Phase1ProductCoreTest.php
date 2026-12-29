<?php

namespace Tests\Feature\Api\V1;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use App\Models\WholesalePrice;
use App\Services\ModuleManager;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class Phase1ProductCoreTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ModuleManager::clearCache();
        parent::tearDown();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function categoryId(): int
    {
        return (int) Category::orderBy('id')->value('id');
    }

    public function test_svg_upload_is_rejected_while_png_upload_succeeds(): void
    {
        $admin = $this->admin();

        $svg = UploadedFile::fake()->createWithContent(
            'xss.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        );

        $this->actingAs($admin, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $svg], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $png = UploadedFile::fake()->createWithContent(
            'valid.png',
            base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
        );

        $res = $this->actingAs($admin, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $png], ['Accept' => 'application/json'])
            ->assertStatus(201)
            ->assertJsonPath('success', true);

        $uploadId = (int) $res->json('data.id');
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/uploads/' . $uploadId)
            ->assertOk();
    }

    public function test_v2_seller_wholesale_routes_enforce_ownership_and_http_delete(): void
    {
        $admin = $this->admin();
        $catId = $this->categoryId();

        $adminProduct = Product::create([
            'name' => 'Admin Owned Wholesale Item',
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $catId,
            'unit_price' => 500,
            'wholesale_product' => 1,
            'published' => 1,
            'approved' => 1,
            'slug' => 'admin-owned-wh-' . Str::lower(Str::random(6)),
        ]);

        $otherSeller = User::create([
            'name' => 'Other Seller',
            'email' => 'seller-idor-' . Str::lower(Str::random(6)) . '@example.com',
            'password' => Hash::make('Password123!'),
            'user_type' => 'seller',
            'email_verified_at' => now(),
        ]);

        config(['app.system_key' => 'phase1-test-system-key']);
        $v2Headers = ['System-Key' => 'phase1-test-system-key'];

        // GET destroy is no longer routed (hits api.php fallback with success=false, product stays intact)
        $this->actingAs($otherSeller, 'sanctum')
            ->withHeaders($v2Headers)
            ->getJson('/api/v2/seller/wholesale-product/destroy/' . $adminProduct->id)
            ->assertJsonPath('success', false);
        $this->assertDatabaseHas('products', ['id' => $adminProduct->id]);

        // Other seller cannot read or delete admin's product
        $this->actingAs($otherSeller, 'sanctum')
            ->withHeaders($v2Headers)
            ->getJson('/api/v2/seller/wholesale-product/edit/' . $adminProduct->id)
            ->assertStatus(403)
            ->assertJsonPath('result', false);

        $this->actingAs($otherSeller, 'sanctum')
            ->withHeaders($v2Headers)
            ->deleteJson('/api/v2/seller/wholesale-product/destroy/' . $adminProduct->id)
            ->assertStatus(403)
            ->assertJsonPath('result', false);

        $this->assertDatabaseHas('products', ['id' => $adminProduct->id]);

        // Owner CAN delete their own wholesale product via DELETE
        $ownProduct = Product::create([
            'name' => 'Seller Own Wholesale Item',
            'added_by' => 'seller',
            'user_id' => $otherSeller->id,
            'category_id' => $catId,
            'unit_price' => 300,
            'wholesale_product' => 1,
            'published' => 1,
            'approved' => 1,
            'slug' => 'seller-own-wh-' . Str::lower(Str::random(6)),
        ]);
        $this->actingAs($otherSeller, 'sanctum')
            ->withHeaders($v2Headers)
            ->deleteJson('/api/v2/seller/wholesale-product/destroy/' . $ownProduct->id)
            ->assertOk();
        $this->assertDatabaseMissing('products', ['id' => $ownProduct->id]);
    }

    public function test_b2b_groups_endpoint_returns_valid_groups_without_500(): void
    {
        $res = $this->getJson('/api/v1/b2b/groups')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertIsArray($res->json('data'));
        if (count($res->json('data')) > 0) {
            $first = $res->json('data.0');
            $this->assertArrayHasKey('name', $first);
            $this->assertArrayHasKey('name_en', $first);
            $this->assertArrayHasKey('discount_percent', $first);
        }
    }

    public function test_category_delete_requires_reassignment_and_prevents_cycles(): void
    {
        $admin = $this->admin();

        $parentRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/categories', ['name' => 'Phase1 Parent Cat'])
            ->assertStatus(201);
        $parentId = (int) $parentRes->json('data.id');

        $childRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/categories', ['name' => 'Phase1 Child Cat', 'parent_id' => $parentId])
            ->assertStatus(201);
        $childId = (int) $childRes->json('data.id');

        $replacementRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/categories', ['name' => 'Phase1 Replacement Cat'])
            ->assertStatus(201);
        $replacementId = (int) $replacementRes->json('data.id');

        // Cycle prevention: parent cannot move under its own child
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/categories/' . $parentId, ['parent_id' => $childId])
            ->assertStatus(422);

        $prod = Product::create([
            'name' => 'Category Guard Product',
            'added_by' => 'admin',
            'user_id' => $admin->id,
            'category_id' => $childId,
            'unit_price' => 120,
            'published' => 1,
            'approved' => 1,
            'slug' => 'cat-guard-' . Str::lower(Str::random(6)),
        ]);

        // Deleting category with products fails cleanly with 422 (no SQL 500)
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/categories/' . $childId)
            ->assertStatus(422);
        $this->assertDatabaseHas('categories', ['id' => $childId]);

        // Deleting with valid reassign_category_id moves products and succeeds
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/categories/' . $childId, ['reassign_category_id' => $replacementId])
            ->assertOk();
        $this->assertDatabaseMissing('categories', ['id' => $childId]);
        $this->assertSame($replacementId, (int) $prod->fresh()->category_id);
    }

    public function test_edit_preserves_variant_ids_wholesale_tiers_video_link_and_tax_exempt(): void
    {
        $admin = $this->admin();
        $catId = $this->categoryId();

        // Create variant + wholesale product with open-ended top tier (max_qty = null) and video_link
        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products', [
                'name' => 'Phase1 Variant Wholesale Item',
                'category_id' => $catId,
                'unit_price' => 1000,
                'wholesale_product' => true,
                'video_link' => ['https://youtu.be/demo123'],
                'tax_exempt' => false,
                'variants' => [
                    [
                        'variant' => 'Black-M',
                        'sku' => 'P1-BLK-M',
                        'price' => 1000,
                        'qty' => 25,
                        'wholesale_prices' => [
                            ['min_qty' => 10, 'max_qty' => 49, 'price' => 900],
                            ['min_qty' => 50, 'max_qty' => null, 'price' => 800],
                        ],
                    ],
                    [
                        'variant' => 'White-L',
                        'sku' => 'P1-WHT-L',
                        'price' => 1100,
                        'qty' => 15,
                        'wholesale_prices' => [
                            ['min_qty' => 10, 'max_qty' => null, 'price' => 950],
                        ],
                    ],
                ],
            ])
            ->assertStatus(201);

        $productId = (int) $createRes->json('data.id');
        $stocksBefore = ProductStock::where('product_id', $productId)->orderBy('id')->get();
        $this->assertCount(2, $stocksBefore);
        $blackStockId = $stocksBefore->firstWhere('variant', 'Black-M')->id;
        $whiteStockId = $stocksBefore->firstWhere('variant', 'White-L')->id;

        // Verify open-ended max_qty = null saved properly
        $openTier = WholesalePrice::where('product_stock_id', $blackStockId)->where('min_qty', 50)->first();
        $this->assertNotNull($openTier);
        $this->assertNull($openTier->max_qty);

        // Verify showProduct returns video_link cleanly without PHP 8 TypeError and includes variant IDs + wholesale tiers
        $show = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/products/' . $productId)
            ->assertOk()
            ->assertJsonPath('data.wholesale_product', true)
            ->assertJsonPath('data.video_link.0', 'https://youtu.be/demo123');
        $this->assertSame($blackStockId, $show->json('data.variants.0.id'));

        // Edit product via PUT (without sending wholesale_prices) -> must keep variant IDs, wholesale tiers, and save tax_exempt!
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/products/' . $productId, [
                'name' => 'Phase1 Variant Wholesale Item Updated',
                'category_id' => $catId,
                'unit_price' => 1050,
                'tax_exempt' => true,
                'video_link' => ['https://youtu.be/updated456'],
                'variants' => [
                    ['id' => $blackStockId, 'variant' => 'Black-M', 'sku' => 'P1-BLK-M', 'price' => 1050, 'qty' => 30],
                    ['id' => $whiteStockId, 'variant' => 'White-L', 'sku' => 'P1-WHT-L', 'price' => 1150, 'qty' => 20],
                ],
            ])
            ->assertOk();

        $freshProduct = Product::findOrFail($productId);
        $this->assertSame(1, (int) $freshProduct->tax_exempt);
        $this->assertSame(['https://youtu.be/updated456'], $freshProduct->video_link);
        $this->assertSame(50, (int) $freshProduct->current_stock);

        $stocksAfter = ProductStock::where('product_id', $productId)->orderBy('id')->get();
        $this->assertSame($blackStockId, $stocksAfter->firstWhere('variant', 'Black-M')->id);
        $this->assertSame($whiteStockId, $stocksAfter->firstWhere('variant', 'White-L')->id);
        $this->assertSame(2, WholesalePrice::where('product_stock_id', $blackStockId)->count());
        $this->assertSame(1, WholesalePrice::where('product_stock_id', $whiteStockId)->count());

        // Correction 12: With catalog.attributes disabled, editing an existing variant product keeps its variants intact!
        ModuleManager::toggle('catalog.attributes', false, $admin);
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/products/' . $productId, [
                'name' => 'Phase1 Edited While Attributes Off',
                'category_id' => $catId,
                'unit_price' => 1050,
                'variants' => [],
            ])
            ->assertOk();

        $stocksAfterAttrOff = ProductStock::where('product_id', $productId)->orderBy('id')->get();
        $this->assertCount(2, $stocksAfterAttrOff);
        $this->assertSame($blackStockId, $stocksAfterAttrOff->firstWhere('variant', 'Black-M')->id);
        $this->assertSame($whiteStockId, $stocksAfterAttrOff->firstWhere('variant', 'White-L')->id);
    }

    public function test_delete_archives_ordered_product_and_deletes_unordered_product_and_duplicate_clones_wholesale(): void
    {
        $admin = $this->admin();
        $catId = $this->categoryId();

        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products', [
                'name' => 'Phase1 Lifecycle Product',
                'category_id' => $catId,
                'unit_price' => 400,
                'current_stock' => 10,
                'wholesale_product' => true,
                'wholesale_prices' => [
                    ['min_qty' => 5, 'max_qty' => 20, 'price' => 350],
                ],
            ])
            ->assertStatus(201);
        $productId = (int) $createRes->json('data.id');

        // Duplicate clones wholesale tiers
        $dupRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/products/' . $productId . '/duplicate')
            ->assertStatus(201);
        $dupId = (int) $dupRes->json('data.id');
        $dupStock = ProductStock::where('product_id', $dupId)->firstOrFail();
        $this->assertSame(1, WholesalePrice::where('product_stock_id', $dupStock->id)->count());

        // Unordered duplicate deletes completely including wholesale_prices
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/products/' . $dupId)
            ->assertOk()
            ->assertJsonPath('data.action', 'deleted');
        $this->assertDatabaseMissing('products', ['id' => $dupId]);
        $this->assertSame(0, WholesalePrice::where('product_stock_id', $dupStock->id)->count());

        // Ordered product gets archived instead of deleted (Correction 8)
        $order = Order::create([
            'user_id' => $admin->id,
            'seller_id' => $admin->id,
            'shipping_type' => 'home_delivery',
            'delivery_status' => 'pending',
            'payment_status' => 'unpaid',
            'grand_total' => 400,
            'code' => 'P1-ORD-' . Str::upper(Str::random(6)),
            'date' => time(),
        ]);
        OrderDetail::create([
            'order_id' => $order->id,
            'seller_id' => $admin->id,
            'product_id' => $productId,
            'price' => 400,
            'quantity' => 1,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/products/' . $productId)
            ->assertOk()
            ->assertJsonPath('data.action', 'archived');

        $archived = Product::find($productId);
        $this->assertNotNull($archived);
        $this->assertNotNull($archived->archived_at);
        $this->assertSame(0, (int) $archived->published);

        // Storefront hides archived product
        $this->getJson('/api/v1/products/' . $archived->slug)->assertStatus(404);
    }

    public function test_staff_rbac_enforced_and_super_admin_not_locked_out(): void
    {
        $admin = $this->admin();
        $catId = $this->categoryId();

        // Super Admin passes
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/products')
            ->assertOk()
            ->assertJsonStructure(['meta' => ['summary' => ['total', 'published', 'low_stock', 'archived']]]);

        // Staff with no catalog permissions is denied
        $emptyRole = Role::create(['name' => 'NoCatalog ' . Str::random(5), 'guard_name' => 'web']);
        $staff = User::create([
            'name' => 'Restricted Staff',
            'email' => 'staff-nocat-' . Str::lower(Str::random(6)) . '@example.com',
            'password' => Hash::make('Password123!'),
            'user_type' => 'staff',
            'email_verified_at' => now(),
        ]);
        $staff->assignRole($emptyRole);

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/products')->assertStatus(403);
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/admin/products', ['name' => 'X', 'category_id' => $catId, 'unit_price' => 10])->assertStatus(403);
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/admin/categories', ['name' => 'X'])->assertStatus(403);

        // Granting view_products allows reading list, still denies delete
        $emptyRole->syncPermissions(['view_products']);
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();

        $this->actingAs($staff->fresh(), 'sanctum')->getJson('/api/v1/admin/products')->assertOk();
        $this->actingAs($staff->fresh(), 'sanctum')->deleteJson('/api/v1/admin/products/1')->assertStatus(403);
    }

    public function test_retail_product_does_not_leak_wholesale_tiers_on_storefront(): void
    {
        // Product #1 in live/test DB has wholesale_product = 0 with leftover wholesale_prices rows.
        $retail = Product::where('wholesale_product', 0)
            ->where('published', 1)
            ->where('approved', 1)
            ->whereHas('stocks.wholesalePrices')
            ->first();

        if (!$retail) {
            $this->markTestSkipped('No retail product with leftover wholesale_prices rows present.');
        }

        $res = $this->getJson('/api/v1/products/' . $retail->slug)
            ->assertOk();

        foreach ($res->json('data.product.stocks', []) as $stockRow) {
            $this->assertEmpty($stockRow['wholesale_prices'], 'Retail product must not expose stale wholesale_prices rows.');
        }
    }
}
