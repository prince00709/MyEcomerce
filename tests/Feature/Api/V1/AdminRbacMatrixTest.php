<?php

namespace Tests\Feature\Api\V1;

use App\Models\Addon;
use App\Models\Blog;
use App\Models\BlogCategory;
use App\Models\BusinessSetting;
use App\Models\CombinedOrder;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AdminRbacMatrixTest extends TestCase
{
    use DatabaseTransactions;

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function createUser(string $userType = 'customer'): User
    {
        $u = new User();
        $u->name = ucfirst($userType) . ' ' . Str::random(5);
        $u->email = $userType . '_' . Str::lower(Str::random(10)) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = $userType;
        $u->email_verified_at = now();
        $u->banned = 0;
        $u->balance = 0;
        $u->save();

        return $u->fresh();
    }

    private function createStaff(array $permissions = []): User
    {
        $staff = $this->createUser('staff');
        $role = Role::create([
            'name' => 'RbacTest_' . Str::random(6),
            'guard_name' => 'web',
        ]);

        if (!empty($permissions)) {
            $models = [];
            foreach ($permissions as $perm) {
                $models[] = Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
            }
            $role->syncPermissions($models);
        }

        $staff->assignRole($role);

        return $staff->fresh();
    }

    private function createOrder(User $customer, User $seller): Order
    {
        $combined = new CombinedOrder();
        $combined->user_id = $customer->id;
        $combined->shipping_address = json_encode([
            'name' => $customer->name,
            'email' => $customer->email,
            'phone' => '01700000000',
            'address' => 'Test Address',
            'city' => 'Dhaka',
            'country' => 'Bangladesh',
        ]);
        $combined->grand_total = 150.00;
        $combined->save();

        $order = new Order();
        $order->combined_order_id = $combined->id;
        $order->user_id = $customer->id;
        $order->seller_id = $seller->id;
        $order->shipping_address = $combined->shipping_address;
        $order->shipping_type = 'home_delivery';
        $order->delivery_status = 'pending';
        $order->payment_type = 'cash_on_delivery';
        $order->payment_status = 'unpaid';
        $order->grand_total = 150.00;
        $order->coupon_discount = 0;
        $order->code = 'RBAC-' . strtoupper(Str::random(8));
        $order->date = time();
        $order->save();

        return $order->fresh();
    }

    private function createShopFor(User $owner): Shop
    {
        $shop = new Shop();
        $shop->user_id = $owner->id;
        $shop->name = 'Shop ' . Str::random(5);
        $shop->slug = 'shop-' . Str::lower(Str::random(8));
        $shop->verification_status = 0;
        $shop->save();

        return $shop->fresh();
    }

    // ------------------------------------------------------------------
    // 1. Unauthenticated & Non-Admin Role Rejection
    // ------------------------------------------------------------------

    public function test_unauthenticated_and_non_admin_users_are_rejected_across_admin_v1(): void
    {
        $endpoints = [
            ['GET', '/api/v1/admin/dashboard'],
            ['GET', '/api/v1/admin/reports/earning-payout'],
            ['GET', '/api/v1/admin/orders'],
            ['GET', '/api/v1/admin/customers'],
            ['GET', '/api/v1/admin/sellers'],
            ['GET', '/api/v1/admin/website/select-homepage'],
            ['GET', '/api/v1/admin/settings'],
            ['GET', '/api/v1/admin/shipping/locations/summary'],
            ['GET', '/api/v1/admin/currencies/rates/history'],
            ['GET', '/api/v1/admin/modules'],
            ['GET', '/api/v1/admin/staff'],
            ['GET', '/api/v1/admin/ai/dashboard'],
        ];

        foreach ($endpoints as [$method, $uri]) {
            $this->json($method, $uri)->assertStatus(401);
        }

        $customer = $this->createUser('customer');
        $seller = $this->createUser('seller');

        foreach ([$customer, $seller] as $actor) {
            foreach ($endpoints as [$method, $uri]) {
                $this->actingAs($actor, 'sanctum')
                    ->json($method, $uri)
                    ->assertStatus(403)
                    ->assertJsonPath('success', false);
            }
        }
    }

    // ------------------------------------------------------------------
    // 2. Admin & Super Admin Retain Legitimate Access
    // ------------------------------------------------------------------

    public function test_admin_and_super_admin_retain_access_even_if_role_pivot_is_empty(): void
    {
        $admin = $this->admin();
        $superRole = Role::whereRaw('LOWER(name) = ?', ['super admin'])->first();
        if ($superRole) {
            $superRole->syncPermissions([]);
        }

        foreach ([
            '/api/v1/admin/dashboard',
            '/api/v1/admin/reports/earning-payout',
            '/api/v1/admin/orders',
            '/api/v1/admin/customers',
            '/api/v1/admin/sellers',
            '/api/v1/admin/website/select-homepage',
            '/api/v1/admin/settings',
            '/api/v1/admin/shipping',
            '/api/v1/admin/shipping/locations/summary',
            '/api/v1/admin/payments',
            '/api/v1/admin/currencies/rates/history',
            '/api/v1/admin/support',
            '/api/v1/admin/uploads',
            '/api/v1/admin/languages',
            '/api/v1/admin/staff',
            '/api/v1/admin/roles',
            '/api/v1/admin/modules',
            '/api/v1/admin/addons',
            '/api/v1/admin/ai/dashboard',
            '/api/v1/admin/ai/providers',
            '/api/v1/admin/ai/features',
            '/api/v1/admin/ai/prompts',
            '/api/v1/admin/ai/reports',
            '/api/v1/admin/ai/conversations',
        ] as $uri) {
            $this->actingAs($admin, 'sanctum')
                ->getJson($uri)
                ->assertOk()
                ->assertJsonPath('success', true);
        }
    }

    // ------------------------------------------------------------------
    // 3. Unprivileged Staff Denied (403) Across Every Previously Unguarded Controller
    // ------------------------------------------------------------------

    public function test_staff_without_permissions_receives_403_on_all_previously_unguarded_controllers(): void
    {
        $noPermStaff = $this->createStaff([]);
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');
        $order = $this->createOrder($buyer, $seller);
        $shop = $this->createShopFor($seller);

        $guardedEndpoints = [
            // AdminDashboardController
            ['GET', '/api/v1/admin/dashboard'],
            ['GET', '/api/v1/admin/reports'],
            // AdminReportController
            ['GET', '/api/v1/admin/reports/filters-meta'],
            ['GET', '/api/v1/admin/reports/earning-payout'],
            ['GET', '/api/v1/admin/reports/inhouse-sales'],
            ['GET', '/api/v1/admin/reports/stock'],
            ['GET', '/api/v1/admin/reports/wishlist'],
            // AdminOperationsController
            ['GET', '/api/v1/admin/orders'],
            ['GET', "/api/v1/admin/orders/{$order->id}"],
            ['PUT', "/api/v1/admin/orders/{$order->id}/status", ['delivery_status' => 'confirmed']],
            ['DELETE', "/api/v1/admin/orders/{$order->id}"],
            ['GET', '/api/v1/admin/customers'],
            ['POST', '/api/v1/admin/customers', ['name' => 'X']],
            ['POST', "/api/v1/admin/customers/{$buyer->id}/impersonate"],
            ['GET', '/api/v1/admin/withdrawals'],
            ['GET', '/api/v1/admin/ecomercenext/homepage'],
            ['GET', '/api/v1/admin/ecomercenext/b2b'],
            // AdminSellerController
            ['GET', '/api/v1/admin/sellers'],
            ['POST', '/api/v1/admin/sellers', ['name' => 'X']],
            ['POST', '/api/v1/admin/sellers/bulk-action', ['action' => 'verify', 'ids' => [$shop->id]]],
            ['GET', '/api/v1/admin/sellers/payouts'],
            ['GET', '/api/v1/admin/sellers/commission-settings'],
            ['GET', '/api/v1/admin/sellers/verification-form'],
            ['POST', "/api/v1/admin/sellers/{$shop->id}/impersonate"],
            ['DELETE', "/api/v1/admin/sellers/{$shop->id}"],
            // AdminWebsiteSetupController
            ['GET', '/api/v1/admin/website/select-homepage'],
            ['PUT', '/api/v1/admin/website/select-homepage', []],
            ['GET', '/api/v1/admin/website/header'],
            ['GET', '/api/v1/admin/website/footer'],
            ['GET', '/api/v1/admin/website/appearance'],
            ['GET', '/api/v1/admin/website/auth-layout'],
            ['GET', '/api/v1/admin/website/pages'],
            // AdminSettingsController
            ['GET', '/api/v1/admin/settings'],
            ['PUT', '/api/v1/admin/settings', ['settings' => ['website_name' => 'Hacked']]],
            ['POST', '/api/v1/admin/settings/reveal-secret', ['key' => 'mail_password']],
            ['POST', '/api/v1/admin/settings/test-smtp'],
            ['GET', '/api/v1/admin/marketing'],
            ['GET', '/api/v1/admin/staff'],
            ['POST', '/api/v1/admin/system/clear-cache'],
            ['GET', '/api/v1/admin/system/migrations'],
            // AdminLocationController
            ['GET', '/api/v1/admin/shipping/locations/summary'],
            ['GET', '/api/v1/admin/shipping/locations/states'],
            ['GET', '/api/v1/admin/shipping/locations/cities'],
            ['GET', '/api/v1/admin/shipping/locations/areas'],
            // AdminCurrencyRateController
            ['GET', '/api/v1/admin/currencies/rates/history'],
            ['POST', '/api/v1/admin/currencies/rates/apply', []],
            // AdminModuleController (reads & writes)
            ['GET', '/api/v1/admin/modules'],
            ['GET', '/api/v1/admin/modules/logs'],
            ['POST', '/api/v1/admin/modules/blog/preview', ['enabled' => false]],
            ['POST', '/api/v1/admin/modules/blog/toggle', ['enabled' => false]],
            // AdminExtendedController (non-catalog endpoints)
            ['GET', '/api/v1/admin/reviews'],
            ['GET', '/api/v1/admin/coupons'],
            ['GET', '/api/v1/admin/subscribers'],
            ['GET', '/api/v1/admin/blogs'],
            ['GET', '/api/v1/admin/flash-deals'],
            ['GET', '/api/v1/admin/shipping'],
            ['GET', '/api/v1/admin/payments'],
            ['GET', '/api/v1/admin/support'],
            ['GET', '/api/v1/admin/uploads'],
            ['GET', '/api/v1/admin/languages'],
            ['GET', '/api/v1/admin/roles'],
            ['POST', '/api/v1/admin/roles', ['name' => 'Rogue']],
            ['POST', '/api/v1/admin/staff', ['name' => 'Rogue']],
            ['GET', '/api/v1/admin/addons'],
            ['POST', '/api/v1/admin/marketing/bulk-action', ['entity' => 'coupons', 'action' => 'deactivate', 'ids' => [1]]],
            // All 6 Admin AI Controllers
            ['GET', '/api/v1/admin/ai/dashboard'],
            ['PATCH', '/api/v1/admin/ai/master-toggle', ['enabled' => false]],
            ['GET', '/api/v1/admin/ai/providers'],
            ['GET', '/api/v1/admin/ai/features'],
            ['GET', '/api/v1/admin/ai/prompts'],
            ['GET', '/api/v1/admin/ai/reports'],
            ['GET', '/api/v1/admin/ai/conversations'],
            // Previously protected controllers remain protected
            ['GET', '/api/v1/admin/products'],
            ['GET', '/api/v1/admin/products/stock'],
            ['GET', '/api/v1/admin/group-products'],
            ['GET', '/api/v1/admin/translations'],
        ];

        foreach ($guardedEndpoints as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $resp = $this->actingAs($noPermStaff, 'sanctum')->json($method, $uri, $payload);
            $this->assertSame(
                403,
                $resp->getStatusCode(),
                "Expected 403 for unprivileged staff on {$method} {$uri}, got {$resp->getStatusCode()}"
            );
            $this->assertFalse((bool) $resp->json('success'));
        }
    }

    // ------------------------------------------------------------------
    // 4. Read Permissions Do NOT Grant Write/Delete Access
    // ------------------------------------------------------------------

    public function test_read_permissions_grant_reads_only_and_deny_write_or_destructive_actions(): void
    {
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');
        $order = $this->createOrder($buyer, $seller);
        $shop = $this->createShopFor($seller);

        // Orders: view_all_orders allows GET, denies PUT status and DELETE
        $orderViewer = $this->createStaff(['view_all_orders']);
        $this->actingAs($orderViewer, 'sanctum')->getJson('/api/v1/admin/orders')->assertOk();
        $this->actingAs($orderViewer, 'sanctum')->getJson("/api/v1/admin/orders/{$order->id}")->assertOk();
        $this->actingAs($orderViewer, 'sanctum')->putJson("/api/v1/admin/orders/{$order->id}/status", ['delivery_status' => 'confirmed'])->assertStatus(403);
        $this->actingAs($orderViewer, 'sanctum')->deleteJson("/api/v1/admin/orders/{$order->id}")->assertStatus(403);

        // Orders: update_order_status allows PUT status, denies DELETE
        $orderUpdater = $this->createStaff(['update_order_status']);
        $this->actingAs($orderUpdater, 'sanctum')->putJson("/api/v1/admin/orders/{$order->id}/status", ['delivery_status' => 'confirmed'])->assertOk();
        $this->actingAs($orderUpdater, 'sanctum')->deleteJson("/api/v1/admin/orders/{$order->id}")->assertStatus(403);

        // Orders: delete_orders allows DELETE
        $orderDeleter = $this->createStaff(['delete_orders']);
        $this->actingAs($orderDeleter, 'sanctum')->deleteJson("/api/v1/admin/orders/{$order->id}")->assertOk();
        $this->assertDatabaseMissing('orders', ['id' => $order->id]);

        // Customers: view_customers allows GET, denies POST/PUT/DELETE/ban/impersonate
        $customerViewer = $this->createStaff(['view_customers']);
        $this->actingAs($customerViewer, 'sanctum')->getJson('/api/v1/admin/customers')->assertOk();
        $this->actingAs($customerViewer, 'sanctum')->getJson("/api/v1/admin/customers/{$buyer->id}")->assertOk();
        $this->actingAs($customerViewer, 'sanctum')->postJson("/api/v1/admin/customers/{$buyer->id}/toggle-ban")->assertStatus(403);
        $this->actingAs($customerViewer, 'sanctum')->postJson("/api/v1/admin/customers/{$buyer->id}/impersonate")->assertStatus(403);
        $this->actingAs($customerViewer, 'sanctum')->deleteJson("/api/v1/admin/customers/{$buyer->id}")->assertStatus(403);

        // Sellers: view_sellers allows GET, denies POST/PUT/DELETE/bulk/pay/impersonate
        $sellerViewer = $this->createStaff(['view_sellers']);
        $this->actingAs($sellerViewer, 'sanctum')->getJson('/api/v1/admin/sellers')->assertOk();
        $this->actingAs($sellerViewer, 'sanctum')->getJson("/api/v1/admin/sellers/{$shop->id}")->assertOk();
        $this->actingAs($sellerViewer, 'sanctum')->postJson('/api/v1/admin/sellers/bulk-action', ['action' => 'ban', 'ids' => [$shop->id]])->assertStatus(403);
        $this->actingAs($sellerViewer, 'sanctum')->postJson("/api/v1/admin/sellers/{$shop->id}/impersonate")->assertStatus(403);
        $this->actingAs($sellerViewer, 'sanctum')->deleteJson("/api/v1/admin/sellers/{$shop->id}")->assertStatus(403);

        // Staff: view_staff allows GET /staff and /roles, denies POST/DELETE
        $staffViewer = $this->createStaff(['view_staff']);
        $this->actingAs($staffViewer, 'sanctum')->getJson('/api/v1/admin/staff')->assertOk();
        $this->actingAs($staffViewer, 'sanctum')->getJson('/api/v1/admin/roles')->assertOk();
        $this->actingAs($staffViewer, 'sanctum')->postJson('/api/v1/admin/staff', ['name' => 'No'])->assertStatus(403);
        $this->actingAs($staffViewer, 'sanctum')->postJson('/api/v1/admin/roles', ['name' => 'No'])->assertStatus(403);

        // Modules: manage_modules allows GET /modules & /modules/logs, but toggle remains admin-only
        $moduleViewer = $this->createStaff(['manage_modules']);
        $this->actingAs($moduleViewer, 'sanctum')->getJson('/api/v1/admin/modules')->assertOk();
        $this->actingAs($moduleViewer, 'sanctum')->getJson('/api/v1/admin/modules/logs')->assertOk();
        $this->actingAs($moduleViewer, 'sanctum')->postJson('/api/v1/admin/modules/blog/toggle', ['enabled' => false])->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 5. Authorized Staff Access Across Newly Guarded Domains
    // ------------------------------------------------------------------

    public function test_authorized_staff_can_access_their_assigned_domains_only(): void
    {
        $dashStaff = $this->createStaff(['view_dashboard']);
        $this->actingAs($dashStaff, 'sanctum')->getJson('/api/v1/admin/dashboard')->assertOk();
        $this->actingAs($dashStaff, 'sanctum')->getJson('/api/v1/admin/reports/earning-payout')->assertStatus(403);

        $earningStaff = $this->createStaff(['view_earning_reports']);
        $this->actingAs($earningStaff, 'sanctum')->getJson('/api/v1/admin/reports/earning-payout')->assertOk();
        $this->actingAs($earningStaff, 'sanctum')->getJson('/api/v1/admin/reports/stock')->assertStatus(403);

        $webStaff = $this->createStaff(['manage_website_setup']);
        $this->actingAs($webStaff, 'sanctum')->getJson('/api/v1/admin/website/select-homepage')->assertOk();
        $this->actingAs($webStaff, 'sanctum')->getJson('/api/v1/admin/website/pages')->assertOk();
        $this->actingAs($webStaff, 'sanctum')->getJson('/api/v1/admin/ai/dashboard')->assertStatus(403);

        $shipStaff = $this->createStaff(['manage_shipping']);
        $this->actingAs($shipStaff, 'sanctum')->getJson('/api/v1/admin/shipping')->assertOk();
        $this->actingAs($shipStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/summary')->assertOk();
        $this->actingAs($shipStaff, 'sanctum')->getJson('/api/v1/admin/payments')->assertStatus(403);

        $currStaff = $this->createStaff(['manage_currencies']);
        $this->actingAs($currStaff, 'sanctum')->getJson('/api/v1/admin/currencies/rates/history')->assertOk();
        $this->actingAs($currStaff, 'sanctum')->postJson('/api/v1/admin/payments/toggle', [])->assertStatus(403);

        $aiStaff = $this->createStaff(['manage_ai_tools']);
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/dashboard')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/providers')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/features')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/prompts')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/reports')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/ai/conversations')->assertOk();
        $this->actingAs($aiStaff, 'sanctum')->getJson('/api/v1/admin/orders')->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 6. Object-Level & Data-Scope Enforcement (In-House vs Seller Orders)
    // ------------------------------------------------------------------

    public function test_scoped_order_staff_only_sees_and_opens_orders_within_their_scope(): void
    {
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');
        $inhouseOrder = $this->createOrder($buyer, $this->admin());
        $sellerOrder = $this->createOrder($buyer, $seller);

        // In-house-only staff
        $inhouseStaff = $this->createStaff(['view_inhouse_orders']);
        $inhouseList = $this->actingAs($inhouseStaff, 'sanctum')
            ->getJson('/api/v1/admin/orders?per_page=60')
            ->assertOk();
        $inhouseIds = collect($inhouseList->json('data'))->pluck('id')->all();
        $this->assertContains($inhouseOrder->id, $inhouseIds);
        $this->assertNotContains($sellerOrder->id, $inhouseIds);

        $this->actingAs($inhouseStaff, 'sanctum')->getJson("/api/v1/admin/orders/{$inhouseOrder->id}")->assertOk();
        $this->actingAs($inhouseStaff, 'sanctum')->getJson("/api/v1/admin/orders/{$sellerOrder->id}")->assertStatus(403);

        // Seller-only staff
        $sellerStaff = $this->createStaff(['view_seller_orders']);
        $sellerList = $this->actingAs($sellerStaff, 'sanctum')
            ->getJson('/api/v1/admin/orders?per_page=60')
            ->assertOk();
        $sellerIds = collect($sellerList->json('data'))->pluck('id')->all();
        $this->assertContains($sellerOrder->id, $sellerIds);
        $this->assertNotContains($inhouseOrder->id, $sellerIds);

        $this->actingAs($sellerStaff, 'sanctum')->getJson("/api/v1/admin/orders/{$sellerOrder->id}")->assertOk();
        $this->actingAs($sellerStaff, 'sanctum')->getJson("/api/v1/admin/orders/{$inhouseOrder->id}")->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 7. Bulk Operations & Per-Key Settings Authorization
    // ------------------------------------------------------------------

    public function test_bulk_marketing_and_bulk_seller_actions_enforce_granular_permissions_and_target_safety(): void
    {
        // Marketing bulk action: manage_coupons can deactivate coupons, cannot delete blogs
        $coupon = Coupon::create([
            'user_id' => $this->admin()->id,
            'type' => 'cart_base',
            'code' => 'BULK' . strtoupper(Str::random(6)),
            'details' => json_encode(['min_buy' => 0, 'max_discount' => 100]),
            'discount' => 10,
            'discount_type' => 'percent',
            'start_date' => strtotime('-1 day'),
            'end_date' => strtotime('+7 days'),
            'status' => 1,
        ]);

        $cat = BlogCategory::create([
            'category_name' => 'RBAC Cat ' . Str::random(4),
            'slug' => 'rbac-cat-' . Str::lower(Str::random(6)),
        ]);
        $blog = Blog::create([
            'category_id' => $cat->id,
            'title' => 'RBAC Blog',
            'slug' => 'rbac-blog-' . Str::lower(Str::random(6)),
            'short_description' => 'Short',
            'description' => 'Body',
            'status' => 1,
        ]);

        $couponStaff = $this->createStaff(['manage_coupons']);
        $this->actingAs($couponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'coupons',
                'action' => 'deactivate',
                'ids' => [$coupon->id],
            ])
            ->assertOk();
        $this->assertSame(0, (int) $coupon->fresh()->status);

        $this->actingAs($couponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'blogs',
                'action' => 'delete',
                'ids' => [$blog->id],
            ])
            ->assertStatus(403);
        $this->assertDatabaseHas('blogs', ['id' => $blog->id]);

        // Seller bulk action: manage_seller_verification can verify, cannot ban/delete
        $seller = $this->createUser('seller');
        $sellerShop = $this->createShopFor($seller);
        $verifyStaff = $this->createStaff(['manage_seller_verification']);

        $this->actingAs($verifyStaff, 'sanctum')
            ->postJson('/api/v1/admin/sellers/bulk-action', [
                'action' => 'verify',
                'ids' => [$sellerShop->id],
            ])
            ->assertOk();
        $this->assertSame(1, (int) $sellerShop->fresh()->verification_status);

        $this->actingAs($verifyStaff, 'sanctum')
            ->postJson('/api/v1/admin/sellers/bulk-action', [
                'action' => 'delete',
                'ids' => [$sellerShop->id],
            ])
            ->assertStatus(403);
        $this->assertDatabaseHas('shops', ['id' => $sellerShop->id]);

        // Seller bulk ban MUST NEVER ban an admin user owning a shop
        $adminShop = $this->createShopFor($this->admin());
        $approveStaff = $this->createStaff(['approve_sellers']);
        $this->actingAs($approveStaff, 'sanctum')
            ->postJson('/api/v1/admin/sellers/bulk-action', [
                'action' => 'ban',
                'ids' => [$adminShop->id],
            ])
            ->assertOk()
            ->assertJsonPath('data.count', 0);
        $this->assertSame(0, (int) $this->admin()->fresh()->banned);
    }

    public function test_settings_update_enforces_per_key_permission_groups_atomically(): void
    {
        $smtpStaff = $this->createStaff(['manage_smtp_settings']);
        $origSiteName = BusinessSetting::where('type', 'website_name')->value('value');

        // Allowed SMTP key succeeds
        $this->actingAs($smtpStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['mail_from_name' => 'Audit Mailer'],
            ])
            ->assertOk();

        // Mixing allowed SMTP key with unauthorized general setting rejects atomically (403)
        $this->actingAs($smtpStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => [
                    'mail_from_name' => 'Should Not Apply',
                    'website_name' => 'Hijacked Site',
                ],
            ])
            ->assertStatus(403);

        $this->assertSame($origSiteName, BusinessSetting::where('type', 'website_name')->value('value'));
        $this->assertSame('Audit Mailer', BusinessSetting::where('type', 'mail_from_name')->value('value'));
    }

    // ------------------------------------------------------------------
    // 8. Privilege Escalation Prevention (Staff / Roles / Impersonation)
    // ------------------------------------------------------------------

    public function test_staff_cannot_escalate_privileges_via_staff_edit_role_creation_or_impersonation(): void
    {
        $admin = $this->admin();
        $origEmail = $admin->email;

        // 1. Staff with manage_staff cannot modify primary admin account
        $staffMgr = $this->createStaff(['manage_staff']);
        $otherRole = Role::create(['name' => 'Basic_' . Str::random(5), 'guard_name' => 'web']);
        $this->actingAs($staffMgr, 'sanctum')
            ->putJson("/api/v1/admin/staff/{$admin->id}", [
                'name' => 'Hijacked Admin',
                'email' => 'hijacked@example.test',
                'password' => 'NewPass123!',
                'role_id' => $otherRole->id,
            ])
            ->assertStatus(403);
        $this->assertSame($origEmail, $admin->fresh()->email);

        // 2. Staff with manage_roles_permissions cannot grant permissions they do not hold
        $roleMgr = $this->createStaff(['manage_roles_permissions', 'view_dashboard']);
        $this->actingAs($roleMgr, 'sanctum')
            ->postJson('/api/v1/admin/roles', [
                'name' => 'Escalated_' . Str::random(5),
                'permissions' => ['manage_payment_gateways'],
            ])
            ->assertStatus(403);

        // Creating a role with permissions the staff DOES hold succeeds
        $created = $this->actingAs($roleMgr, 'sanctum')
            ->postJson('/api/v1/admin/roles', [
                'name' => 'Allowed_' . Str::random(5),
                'permissions' => ['view_dashboard'],
            ])
            ->assertStatus(201);

        // Updating that role to add an unheld permission fails with 403
        $roleId = (int) $created->json('data.id');
        $this->actingAs($roleMgr, 'sanctum')
            ->putJson("/api/v1/admin/roles/{$roleId}", [
                'name' => 'Allowed_Updated_' . Str::random(5),
                'permissions' => ['manage_staff'],
            ])
            ->assertStatus(403);

        // 3. Staff with approve_sellers cannot impersonate an admin-owned shop
        $adminShop = $this->createShopFor($admin);
        $sellerMgr = $this->createStaff(['approve_sellers']);
        $this->actingAs($sellerMgr, 'sanctum')
            ->postJson("/api/v1/admin/sellers/{$adminShop->id}/impersonate")
            ->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 9. HIGH-1: Staff & Role Permission-Dominance & Atomic Updates
    // ------------------------------------------------------------------

    public function test_high1_staff_and_role_permission_dominance_prevents_escalation_and_partial_mutations(): void
    {
        $privilegedRole = Role::create([
            'name' => 'FinanceMgr_' . Str::random(5),
            'guard_name' => 'web',
        ]);
        $privilegedRole->syncPermissions([
            Permission::firstOrCreate(['name' => 'manage_payment_gateways', 'guard_name' => 'web']),
            Permission::firstOrCreate(['name' => 'view_dashboard', 'guard_name' => 'web']),
        ]);

        $basicRole = Role::create([
            'name' => 'BasicDash_' . Str::random(5),
            'guard_name' => 'web',
        ]);
        $basicRole->syncPermissions([
            Permission::firstOrCreate(['name' => 'view_dashboard', 'guard_name' => 'web']),
        ]);

        $staffOnlyMgr = $this->createStaff(['manage_staff', 'view_dashboard']);
        $subordinateStaff = $this->createStaff(['view_dashboard']);
        $higherStaff = $this->createStaff(['manage_payment_gateways', 'view_dashboard']);

        // 1. manage_staff-only cannot create a staff account with a role exceeding their permissions
        $newEmail = 'escalated_' . Str::lower(Str::random(6)) . '@example.test';
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->postJson('/api/v1/admin/staff', [
                'name' => 'Escalated Staff',
                'email' => $newEmail,
                'password' => 'Secret123!',
                'role_id' => $privilegedRole->id,
            ])
            ->assertStatus(403);
        $this->assertDatabaseMissing('users', ['email' => $newEmail]);

        // 2. manage_staff-only cannot elevate their own account via PUT /staff/{ownId}
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->putJson("/api/v1/admin/staff/{$staffOnlyMgr->id}", [
                'name' => $staffOnlyMgr->name,
                'email' => $staffOnlyMgr->email,
                'role_id' => $privilegedRole->id,
            ])
            ->assertStatus(403);
        $this->assertFalse($staffOnlyMgr->fresh()->can('manage_payment_gateways'));

        // 3. manage_staff-only cannot assign a privileged role during staff update
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->putJson("/api/v1/admin/staff/{$subordinateStaff->id}", [
                'name' => $subordinateStaff->name,
                'email' => $subordinateStaff->email,
                'role_id' => $privilegedRole->id,
            ])
            ->assertStatus(403);
        $this->assertFalse($subordinateStaff->fresh()->can('manage_payment_gateways'));

        // 4. manage_staff-only cannot modify or delete a higher-privileged staff member
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->putJson("/api/v1/admin/staff/{$higherStaff->id}", [
                'name' => 'Downgraded',
                'email' => $higherStaff->email,
                'role_id' => $basicRole->id,
            ])
            ->assertStatus(403);
        $this->assertTrue($higherStaff->fresh()->can('manage_payment_gateways'));

        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->deleteJson("/api/v1/admin/staff/{$higherStaff->id}")
            ->assertStatus(403);
        $this->assertDatabaseHas('users', ['id' => $higherStaff->id]);

        // 5. Role manager cannot modify or delete a role whose permissions exceed theirs
        $roleMgr = $this->createStaff(['manage_roles_permissions', 'view_dashboard']);
        $origPrivRoleName = $privilegedRole->name;
        $this->actingAs($roleMgr, 'sanctum')
            ->putJson("/api/v1/admin/roles/{$privilegedRole->id}", [
                'name' => 'HijackedRole_' . Str::random(4),
                'permissions' => ['view_dashboard'],
            ])
            ->assertStatus(403);
        $this->assertSame($origPrivRoleName, $privilegedRole->fresh()->name);

        $this->actingAs($roleMgr, 'sanctum')
            ->deleteJson("/api/v1/admin/roles/{$privilegedRole->id}")
            ->assertStatus(403);
        $this->assertDatabaseHas('roles', ['id' => $privilegedRole->id]);

        // 6. Rejected updateRole does NOT partially mutate role name
        $origBasicName = $basicRole->name;
        $this->actingAs($roleMgr, 'sanctum')
            ->putJson("/api/v1/admin/roles/{$basicRole->id}", [
                'name' => 'ShouldNotRename_' . Str::random(4),
                'permissions' => ['view_dashboard', 'manage_payment_gateways'],
            ])
            ->assertStatus(403);
        $this->assertSame($origBasicName, $basicRole->fresh()->name);

        // 7. Legitimate subordinate staff management still works when actor dominates target + role
        $legitEmail = 'sub_' . Str::lower(Str::random(6)) . '@example.test';
        $created = $this->actingAs($staffOnlyMgr, 'sanctum')
            ->postJson('/api/v1/admin/staff', [
                'name' => 'Subordinate',
                'email' => $legitEmail,
                'password' => 'Secret123!',
                'role_id' => $basicRole->id,
            ])
            ->assertStatus(201);
        $createdId = (int) $created->json('data.id');
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->putJson("/api/v1/admin/staff/{$createdId}", [
                'name' => 'Subordinate Updated',
                'email' => $legitEmail,
                'role_id' => $basicRole->id,
            ])
            ->assertOk();
        $this->actingAs($staffOnlyMgr, 'sanctum')
            ->deleteJson("/api/v1/admin/staff/{$createdId}")
            ->assertOk();

        // 8. Primary admin retains full staff/role management
        $adminStaffEmail = 'adm_staff_' . Str::lower(Str::random(6)) . '@example.test';
        $this->actingAs($this->admin(), 'sanctum')
            ->postJson('/api/v1/admin/staff', [
                'name' => 'Admin Created Finance',
                'email' => $adminStaffEmail,
                'password' => 'Secret123!',
                'role_id' => $privilegedRole->id,
            ])
            ->assertStatus(201);
    }

    // ------------------------------------------------------------------
    // 10. HIGH-2: Single-Record Seller Mutations Protect Admin-Owned Shops
    // ------------------------------------------------------------------

    public function test_high2_single_record_seller_mutations_block_admin_owned_shops_and_allow_real_sellers(): void
    {
        $admin = $this->admin();
        $origAdminEmail = $admin->email;
        $origAdminPassword = $admin->password;
        $origAdminBanned = (int) $admin->banned;
        $origAdminSuspicious = (int) ($admin->is_suspicious ?? 0);
        $adminShop = $this->createShopFor($admin);

        // Staff with edit_seller cannot overwrite admin email/password via seller update
        $editorStaff = $this->createStaff(['edit_seller']);
        $this->actingAs($editorStaff, 'sanctum')
            ->putJson("/api/v1/admin/sellers/{$adminShop->id}", [
                'name' => 'Takeover',
                'email' => 'takeover_' . Str::lower(Str::random(6)) . '@example.test',
                'password' => 'HackedPass123!',
                'shop_name' => 'Hijacked Shop',
            ])
            ->assertStatus(403);
        $freshAdmin = $admin->fresh();
        $this->assertSame($origAdminEmail, $freshAdmin->email);
        $this->assertSame($origAdminPassword, $freshAdmin->password);

        // Staff with approve_sellers cannot ban, mark suspicious, or delete an admin-owned shop
        $sellerMgr = $this->createStaff(['approve_sellers']);
        $this->actingAs($sellerMgr, 'sanctum')
            ->postJson("/api/v1/admin/sellers/{$adminShop->id}/toggle-ban")
            ->assertStatus(403);
        $this->assertSame($origAdminBanned, (int) $admin->fresh()->banned);

        $this->actingAs($sellerMgr, 'sanctum')
            ->postJson("/api/v1/admin/sellers/{$adminShop->id}/toggle-suspicious")
            ->assertStatus(403);
        $this->assertSame($origAdminSuspicious, (int) ($admin->fresh()->is_suspicious ?? 0));

        $this->actingAs($sellerMgr, 'sanctum')
            ->deleteJson("/api/v1/admin/sellers/{$adminShop->id}")
            ->assertStatus(403);
        $this->assertDatabaseHas('shops', ['id' => $adminShop->id]);
        $this->assertDatabaseHas('users', ['id' => $admin->id]);

        // Legitimate real seller mutations continue working for authorized staff
        $realSeller = $this->createUser('seller');
        $sellerShop = $this->createShopFor($realSeller);
        $updatedEmail = 'updated_seller_' . Str::lower(Str::random(6)) . '@example.test';

        $this->actingAs($editorStaff, 'sanctum')
            ->putJson("/api/v1/admin/sellers/{$sellerShop->id}", [
                'name' => 'Updated Seller',
                'email' => $updatedEmail,
                'shop_name' => 'Updated Seller Shop',
            ])
            ->assertOk();
        $this->assertSame($updatedEmail, $realSeller->fresh()->email);

        $this->actingAs($sellerMgr, 'sanctum')
            ->postJson("/api/v1/admin/sellers/{$sellerShop->id}/toggle-ban")
            ->assertOk();
        $this->assertSame(1, (int) $realSeller->fresh()->banned);

        $this->actingAs($sellerMgr, 'sanctum')
            ->postJson("/api/v1/admin/sellers/{$sellerShop->id}/toggle-suspicious")
            ->assertOk();
        $this->assertSame(1, (int) $realSeller->fresh()->is_suspicious);

        $this->actingAs($sellerMgr, 'sanctum')
            ->deleteJson("/api/v1/admin/sellers/{$sellerShop->id}")
            ->assertOk();
        $this->assertDatabaseMissing('shops', ['id' => $sellerShop->id]);
    }

    // ------------------------------------------------------------------
    // 11. HIGH-3: Manual Payment Read Permission Cannot Create/Update/Delete
    // ------------------------------------------------------------------

    public function test_high3_manual_payment_read_permission_cannot_create_update_or_delete(): void
    {
        if (!Schema::hasTable('manual_payment_methods')) {
            $this->markTestSkipped('manual_payment_methods table not present.');
        }

        $existingId = DB::table('manual_payment_methods')->insertGetId([
            'type' => 'custom_payment',
            'heading' => 'Audit Wire ' . Str::random(4),
            'description' => 'Initial instructions',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Read-only staff: allowed on GET /payments, denied on POST/PUT/DELETE /manual-payments
        $reader = $this->createStaff(['view_all_manual_payment_methods']);
        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/admin/payments')->assertOk();
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/admin/manual-payments', [
            'heading' => 'Unauthorized',
            'type' => 'custom_payment',
            'description' => 'Blocked',
        ])->assertStatus(403);
        $this->actingAs($reader, 'sanctum')->putJson("/api/v1/admin/manual-payments/{$existingId}", [
            'heading' => 'Unauthorized Edit',
        ])->assertStatus(403);
        $this->actingAs($reader, 'sanctum')->deleteJson("/api/v1/admin/manual-payments/{$existingId}")
            ->assertStatus(403);
        $this->assertDatabaseHas('manual_payment_methods', ['id' => $existingId]);

        // Granular add/edit/delete permissions strictly match their own actions
        $adder = $this->createStaff(['add_manual_payment_method']);
        $created = $this->actingAs($adder, 'sanctum')->postJson('/api/v1/admin/manual-payments', [
            'heading' => 'Granular Wire ' . Str::random(4),
            'type' => 'custom_payment',
            'description' => 'Created by adder',
        ])->assertStatus(201);
        $createdId = (int) $created->json('data.id');
        $this->actingAs($adder, 'sanctum')->putJson("/api/v1/admin/manual-payments/{$createdId}", ['heading' => 'No'])->assertStatus(403);
        $this->actingAs($adder, 'sanctum')->deleteJson("/api/v1/admin/manual-payments/{$createdId}")->assertStatus(403);

        $editor = $this->createStaff(['edit_manual_payment_method']);
        $this->actingAs($editor, 'sanctum')->putJson("/api/v1/admin/manual-payments/{$createdId}", [
            'heading' => 'Edited Wire',
            'type' => 'custom_payment',
            'description' => 'Updated by editor',
        ])->assertOk();
        $this->actingAs($editor, 'sanctum')->deleteJson("/api/v1/admin/manual-payments/{$createdId}")->assertStatus(403);

        $deleter = $this->createStaff(['delete_manual_payment_method']);
        $this->actingAs($deleter, 'sanctum')->postJson('/api/v1/admin/manual-payments', ['heading' => 'No'])->assertStatus(403);
        $this->actingAs($deleter, 'sanctum')->deleteJson("/api/v1/admin/manual-payments/{$createdId}")->assertOk();
        $this->assertDatabaseMissing('manual_payment_methods', ['id' => $createdId]);

        // Broad payment admin retains all manual payment operations
        $broadPayMgr = $this->createStaff(['manage_payment_gateways']);
        $this->actingAs($broadPayMgr, 'sanctum')->deleteJson("/api/v1/admin/manual-payments/{$existingId}")->assertOk();
    }

    // ------------------------------------------------------------------
    // 12. MEDIUM-1: Shipping & Location Domain Isolation
    // ------------------------------------------------------------------

    public function test_medium1_shipping_and_location_permissions_are_isolated_by_domain(): void
    {
        // Pickup-point-only staff cannot alter courier credentials, shipping config, countries, carriers, or zones
        $pickupStaff = $this->createStaff(['pickup_point_setup']);
        $this->actingAs($pickupStaff, 'sanctum')->getJson('/api/v1/admin/shipping')->assertOk();
        $this->actingAs($pickupStaff, 'sanctum')->postJson('/api/v1/admin/shipping/provider-credentials', [
            'provider' => 'pathao',
            'credentials' => ['PATHAO_CLIENT_ID' => 'evil'],
        ])->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->postJson('/api/v1/admin/shipping/provider-toggle', [
            'provider' => 'pathao',
            'active' => false,
        ])->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->postJson('/api/v1/admin/shipping/strategy', [
            'shipping_type' => 'flat_rate',
        ])->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->postJson('/api/v1/admin/shipping/config', [])->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/carriers/1')->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/zones/1')->assertStatus(403);
        $this->actingAs($pickupStaff, 'sanctum')->postJson('/api/v1/admin/shipping/countries', ['name' => 'Test'])->assertStatus(403);

        // Country-only staff cannot delete carriers/zones or change credentials
        $countryStaff = $this->createStaff(['shipping_country_setting']);
        $this->actingAs($countryStaff, 'sanctum')->getJson('/api/v1/admin/shipping')->assertOk();
        $this->actingAs($countryStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/carriers/1')->assertStatus(403);
        $this->actingAs($countryStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/zones/1')->assertStatus(403);
        $this->actingAs($countryStaff, 'sanctum')->postJson('/api/v1/admin/shipping/provider-credentials', [])->assertStatus(403);

        // Carrier-only staff cannot delete zones or pickup points
        $carrierStaff = $this->createStaff(['manage_carriers']);
        $this->actingAs($carrierStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/zones/1')->assertStatus(403);
        $this->actingAs($carrierStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/pickup-points/1')->assertStatus(403);

        // State-only staff can read states, cannot touch cities or areas or seed-areas
        $stateStaff = $this->createStaff(['manage_shipping_states']);
        $this->actingAs($stateStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/summary')->assertOk();
        $this->actingAs($stateStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/states')->assertOk();
        $this->actingAs($stateStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/cities')->assertStatus(403);
        $this->actingAs($stateStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/areas')->assertStatus(403);
        $this->actingAs($stateStaff, 'sanctum')->deleteJson('/api/v1/admin/shipping/locations/areas/1')->assertStatus(403);
        $this->actingAs($stateStaff, 'sanctum')->postJson('/api/v1/admin/shipping/locations/seed-areas')->assertStatus(403);

        // City-only staff can read cities, cannot access states or areas
        $cityStaff = $this->createStaff(['manage_shipping_cities']);
        $this->actingAs($cityStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/cities')->assertOk();
        $this->actingAs($cityStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/states')->assertStatus(403);
        $this->actingAs($cityStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/areas')->assertStatus(403);

        // Area-only staff can read areas, cannot access states or cities
        $areaStaff = $this->createStaff(['manage_shipping_areas']);
        $this->actingAs($areaStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/areas')->assertOk();
        $this->actingAs($areaStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/states')->assertStatus(403);
        $this->actingAs($areaStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/cities')->assertStatus(403);

        // Broad manage_shipping staff retains access across all domains
        $broadShipStaff = $this->createStaff(['manage_shipping']);
        $this->actingAs($broadShipStaff, 'sanctum')->getJson('/api/v1/admin/shipping')->assertOk();
        $this->actingAs($broadShipStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/states')->assertOk();
        $this->actingAs($broadShipStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/cities')->assertOk();
        $this->actingAs($broadShipStaff, 'sanctum')->getJson('/api/v1/admin/shipping/locations/areas')->assertOk();
    }

    // ------------------------------------------------------------------
    // 13. MEDIUM-2: Safe Scoped Gate::before (Banned & Non-Spatie Abilities)
    // ------------------------------------------------------------------

    public function test_medium2_gate_before_blocks_banned_admins_and_never_bypasses_custom_or_model_gates(): void
    {
        $admin = $this->admin();

        $superRole = Role::firstOrCreate(['name' => 'Super Admin', 'guard_name' => 'web']);
        $superStaff = $this->createUser('staff');
        $superStaff->assignRole($superRole);
        $superStaff = $superStaff->fresh();

        // Active Admin & Super Admin pass recognized Spatie permissions (including unseeded ACTIVE_PERMISSIONS)
        $this->assertTrue($admin->can('view_dashboard'));
        $this->assertTrue($admin->can('view_stock'));
        $this->assertTrue($superStaff->can('view_dashboard'));
        $this->assertTrue($superStaff->can('view_stock'));

        // Custom non-Spatie Gate and parameterized model Gate MUST NOT be bypassed
        Gate::define('audit_custom_non_spatie_gate', fn () => false);
        Gate::define('audit_model_policy_ability', fn ($u, $model) => false);

        $this->assertFalse($admin->can('audit_custom_non_spatie_gate'));
        $this->assertFalse($superStaff->can('audit_custom_non_spatie_gate'));
        $this->assertFalse($admin->can('audit_model_policy_ability', $admin));
        $this->assertFalse($superStaff->can('audit_model_policy_ability', $superStaff));

        // Banned Admin is rejected both at Gate level and HTTP Admin V1
        $bannedAdmin = $this->createUser('admin');
        $bannedAdmin->banned = 1;
        $bannedAdmin->save();
        $bannedAdmin = $bannedAdmin->fresh();

        $this->assertFalse($bannedAdmin->can('view_dashboard'));
        $this->actingAs($bannedAdmin, 'sanctum')->getJson('/api/v1/admin/dashboard')->assertStatus(403);

        // Banned Super Admin staff (even with direct Spatie permission!) is rejected at Gate & HTTP
        $bannedSuper = $this->createStaff(['view_dashboard']);
        $bannedSuper->assignRole($superRole);
        $bannedSuper->banned = 1;
        $bannedSuper->save();
        $bannedSuper = $bannedSuper->fresh();

        $this->assertFalse($bannedSuper->can('view_dashboard'));
        $this->actingAs($bannedSuper, 'sanctum')->getJson('/api/v1/admin/dashboard')->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 14. MEDIUM-3: Settings Read Disclosure, Payment Key Mapping, Addon Toggle Parity
    // ------------------------------------------------------------------

    public function test_medium3_settings_read_disclosure_payment_toggle_mapping_and_addon_toggle_parity(): void
    {
        // A. Language-only staff reading GET /settings must NOT receive infrastructure/integration metadata
        $langStaff = $this->createStaff(['manage_languages']);
        $langResp = $this->actingAs($langStaff, 'sanctum')
            ->getJson('/api/v1/admin/settings')
            ->assertOk();

        $langSettings = (array) $langResp->json('data.settings');
        $this->assertArrayNotHasKey('mail_host', $langSettings);
        $this->assertArrayNotHasKey('mail_username', $langSettings);
        $this->assertArrayNotHasKey('AWS_ACCESS_KEY_ID', $langSettings);
        $this->assertArrayNotHasKey('AWS_BUCKET', $langSettings);
        $this->assertArrayNotHasKey('REDIS_HOST', $langSettings);
        $this->assertArrayNotHasKey('GOOGLE_CLIENT_ID', $langSettings);
        $this->assertArrayNotHasKey('FACEBOOK_APP_ID', $langSettings);
        $this->assertNull($langResp->json('data.system'));
        $this->assertSame([], $langResp->json('data.taxes'));
        $this->assertSame([], $langResp->json('data.currencies'));
        $this->assertNotEmpty($langResp->json('data.languages'));

        // Admin still receives full settings payload including system metadata
        $adminResp = $this->actingAs($this->admin(), 'sanctum')
            ->getJson('/api/v1/admin/settings')
            ->assertOk();
        $this->assertIsArray($adminResp->json('data.system'));
        $this->assertArrayHasKey('php_version', $adminResp->json('data.system'));

        // B. Payment toggle keys require manage_payment_gateways, NOT manage_general_settings
        $generalStaff = $this->createStaff(['manage_general_settings']);
        $this->actingAs($generalStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['stripe_payment' => '1'],
            ])
            ->assertStatus(403);
        $this->actingAs($generalStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['cash_payment' => '1'],
            ])
            ->assertStatus(403);

        $payStaff = $this->createStaff(['manage_payment_gateways']);
        $this->actingAs($payStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['stripe_payment' => '0'],
            ])
            ->assertOk();
        // Mixing payment key with unauthorized general key fails atomically
        $this->actingAs($payStaff, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => ['stripe_payment' => '1', 'website_name' => 'No'],
            ])
            ->assertStatus(403);

        // C. Addon toggle matches AdminModuleController::toggle() — Admin-only
        $addon = Addon::first();
        if (!$addon) {
            $addon = Addon::create([
                'name' => 'Audit Addon',
                'unique_identifier' => 'audit_addon_' . Str::lower(Str::random(5)),
                'version' => '1.0',
                'activated' => 1,
            ]);
        }

        $addonStaff = $this->createStaff(['manage_addons', 'manage_modules']);
        $this->actingAs($addonStaff, 'sanctum')->getJson('/api/v1/admin/addons')->assertOk();
        $this->actingAs($addonStaff, 'sanctum')->postJson("/api/v1/admin/addons/{$addon->id}/toggle")->assertStatus(403);
        $this->actingAs($this->admin(), 'sanctum')->postJson("/api/v1/admin/addons/{$addon->id}/toggle")->assertOk();
    }

    // ------------------------------------------------------------------
    // 15. LOW-2: Granular Marketing Bulk-Action Alignment & Cross-Entity Isolation
    // ------------------------------------------------------------------

    public function test_low2_granular_marketing_bulk_action_allows_matching_entity_and_denies_cross_entity(): void
    {
        $coupon = Coupon::create([
            'user_id' => $this->admin()->id,
            'type' => 'cart_base',
            'code' => 'GRAN' . strtoupper(Str::random(6)),
            'details' => json_encode(['min_buy' => 0, 'max_discount' => 50]),
            'discount' => 5,
            'discount_type' => 'percent',
            'start_date' => strtotime('-1 day'),
            'end_date' => strtotime('+7 days'),
            'status' => 1,
        ]);

        $cat = BlogCategory::create([
            'category_name' => 'Gran Cat ' . Str::random(4),
            'slug' => 'gran-cat-' . Str::lower(Str::random(6)),
        ]);
        $blog = Blog::create([
            'category_id' => $cat->id,
            'title' => 'Gran Blog',
            'slug' => 'gran-blog-' . Str::lower(Str::random(6)),
            'short_description' => 'Short',
            'description' => 'Body',
            'status' => 1,
        ]);

        // edit_coupon-only staff can deactivate coupons, CANNOT delete coupons, CANNOT touch blogs/flash_deals
        $editCouponStaff = $this->createStaff(['edit_coupon']);
        $this->actingAs($editCouponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'coupons',
                'action' => 'deactivate',
                'ids' => [$coupon->id],
            ])
            ->assertOk();
        $this->assertSame(0, (int) $coupon->fresh()->status);

        $this->actingAs($editCouponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'coupons',
                'action' => 'delete',
                'ids' => [$coupon->id],
            ])
            ->assertStatus(403);

        $this->actingAs($editCouponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'blogs',
                'action' => 'delete',
                'ids' => [$blog->id],
            ])
            ->assertStatus(403);
        $this->assertDatabaseHas('blogs', ['id' => $blog->id]);

        // delete_coupon-only staff can delete coupons, denied on blogs
        $delCouponStaff = $this->createStaff(['delete_coupon']);
        $this->actingAs($delCouponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'blogs',
                'action' => 'delete',
                'ids' => [$blog->id],
            ])
            ->assertStatus(403);
        $this->actingAs($delCouponStaff, 'sanctum')
            ->postJson('/api/v1/admin/marketing/bulk-action', [
                'entity' => 'coupons',
                'action' => 'delete',
                'ids' => [$coupon->id],
            ])
            ->assertOk();
        $this->assertDatabaseMissing('coupons', ['id' => $coupon->id]);
    }

    // ------------------------------------------------------------------
    // 16. Expanded Coverage Across Remaining Sensitive Domains
    // ------------------------------------------------------------------

    public function test_remaining_sensitive_domains_enforce_least_privilege_rbac(): void
    {
        $dashOnly = $this->createStaff(['view_dashboard']);

        // Sensitive write/delete routes across refunds, affiliates, club points, support, media, languages, taxes, currencies, vehicles, system, AI
        $sensitiveMutations = [
            ['POST', '/api/v1/admin/refunds/1/status', ['action' => 'approve']],
            ['POST', '/api/v1/admin/affiliates/1/status', ['status' => true]],
            ['PUT', '/api/v1/admin/marketing/affiliate/config', []],
            ['PUT', '/api/v1/admin/marketing/club-points/config', []],
            ['POST', '/api/v1/admin/marketing/club-points/award', []],
            ['POST', '/api/v1/admin/subscribers/bulk-delete', ['ids' => [1]]],
            ['DELETE', '/api/v1/admin/blogs/1'],
            ['DELETE', '/api/v1/admin/flash-deals/1'],
            ['POST', '/api/v1/admin/payments/toggle', ['key' => 'cash_payment', 'active' => true]],
            ['POST', '/api/v1/admin/payments/credentials', []],
            ['DELETE', '/api/v1/admin/taxes/1'],
            ['POST', '/api/v1/admin/currencies/bulk-status', ['ids' => [1], 'status' => 1]],
            ['POST', '/api/v1/admin/support/tickets/1/reply', ['reply' => 'Hi']],
            ['DELETE', '/api/v1/admin/support/conversations/1'],
            ['DELETE', '/api/v1/admin/support/contacts/1'],
            ['DELETE', '/api/v1/admin/uploads/1'],
            ['DELETE', '/api/v1/admin/languages/1'],
            ['DELETE', '/api/v1/admin/website/pages/1'],
            ['PUT', '/api/v1/admin/website/header', []],
            ['PUT', '/api/v1/admin/website/footer', []],
            ['PUT', '/api/v1/admin/website/appearance', []],
            ['PUT', '/api/v1/admin/website/auth-layout', []],
            ['POST', '/api/v1/admin/ecomercenext/rfqs', []],
            ['POST', '/api/v1/admin/vehicles/makes', ['name' => 'TestMake']],
            ['POST', '/api/v1/admin/system/clear-cache'],
            ['POST', '/api/v1/admin/system/migrations/run', ['migrations' => []]],
            ['POST', '/api/v1/admin/ai/providers', []],
        ];

        foreach ($sensitiveMutations as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $resp = $this->actingAs($dashOnly, 'sanctum')->json($method, $uri, $payload);
            $this->assertSame(
                403,
                $resp->getStatusCode(),
                "Expected 403 for view_dashboard-only staff on {$method} {$uri}, got {$resp->getStatusCode()}"
            );
        }

        // Verify positive access for domain-specific staff on key non-overlapping domains
        $taxStaff = $this->createStaff(['manage_vat_tax']);
        $this->actingAs($taxStaff, 'sanctum')->getJson('/api/v1/admin/payments')->assertOk();
        $this->actingAs($taxStaff, 'sanctum')->postJson('/api/v1/admin/payments/toggle', ['key' => 'cash_payment', 'active' => true])->assertStatus(403);

        $mediaStaff = $this->createStaff(['manage_media_library']);
        $this->actingAs($mediaStaff, 'sanctum')->getJson('/api/v1/admin/uploads')->assertOk();
        $this->actingAs($mediaStaff, 'sanctum')->getJson('/api/v1/admin/languages')->assertStatus(403);

        $supportStaff = $this->createStaff(['view_all_support_tickets']);
        $this->actingAs($supportStaff, 'sanctum')->getJson('/api/v1/admin/support')->assertOk();
        $this->actingAs($supportStaff, 'sanctum')->deleteJson('/api/v1/admin/support/tickets/1')->assertStatus(403);

        $cacheStaff = $this->createStaff(['manage_filesystem_cache']);
        $this->actingAs($cacheStaff, 'sanctum')->postJson('/api/v1/admin/system/clear-cache')->assertOk();
        $this->actingAs($cacheStaff, 'sanctum')->getJson('/api/v1/admin/system/migrations')->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 17. Full Distinct Permission-Group Coverage (128 / 128 Route Groups)
    // ------------------------------------------------------------------

    public function test_every_distinct_route_permission_group_rejects_unauthorized_staff(): void
    {
        $unprivileged = $this->createStaff(['view_dashboard']);

        $remainingDistinctGroups = [
            // Reports
            ['GET', '/api/v1/admin/reports/seller-sales'],
            ['GET', '/api/v1/admin/reports/user-searches'],
            ['GET', '/api/v1/admin/reports/commission-history'],
            ['GET', '/api/v1/admin/reports/orders-analytics'],
            // Reviews & Customers
            ['POST', '/api/v1/admin/reviews/1/toggle'],
            ['PUT', '/api/v1/admin/customers/1', []],
            // Sellers
            ['GET', '/api/v1/admin/sellers/category-commissions'],
            ['PATCH', '/api/v1/admin/sellers/1/approval', []],
            ['POST', '/api/v1/admin/sellers/1/verify'],
            ['POST', '/api/v1/admin/sellers/1/rating-followers', []],
            ['POST', '/api/v1/admin/sellers/1/commission', []],
            ['POST', '/api/v1/admin/sellers/1/pay', []],
            // Homepage / Banners / Website Setup
            ['POST', '/api/v1/admin/ecomercenext/homepage/banners', []],
            ['PUT', '/api/v1/admin/ecomercenext/homepage/banners/1', []],
            ['DELETE', '/api/v1/admin/ecomercenext/homepage/banners/1'],
            ['PATCH', '/api/v1/admin/ecomercenext/b2b/accounts/1', []],
            ['GET', '/api/v1/admin/website/select-header'],
            ['POST', '/api/v1/admin/website/pages', []],
            ['PUT', '/api/v1/admin/website/pages/1', []],
            ['GET', '/api/v1/admin/website/pages/1/revisions'],
            // Affiliate & Club Points
            ['GET', '/api/v1/admin/marketing/affiliate'],
            ['GET', '/api/v1/admin/marketing/club-points'],
            // Coupons & Subscribers
            ['POST', '/api/v1/admin/coupons', []],
            ['PUT', '/api/v1/admin/coupons/1', []],
            ['DELETE', '/api/v1/admin/coupons/1'],
            ['POST', '/api/v1/admin/subscribers', []],
            // Blogs & Blog Categories
            ['POST', '/api/v1/admin/blogs', []],
            ['PUT', '/api/v1/admin/blogs/1', []],
            ['POST', '/api/v1/admin/blogs/1/toggle'],
            ['POST', '/api/v1/admin/blog-categories', []],
            ['PUT', '/api/v1/admin/blog-categories/1', []],
            ['DELETE', '/api/v1/admin/blog-categories/1'],
            // Flash Deals
            ['POST', '/api/v1/admin/flash-deals', []],
            ['PUT', '/api/v1/admin/flash-deals/1', []],
            ['POST', '/api/v1/admin/flash-deals/1/toggle'],
            // Support Conversations & Queries
            ['POST', '/api/v1/admin/support/conversations/1/reply', []],
            ['POST', '/api/v1/admin/support/queries/1/reply', []],
            ['DELETE', '/api/v1/admin/support/queries/1'],
        ];

        foreach ($remainingDistinctGroups as $entry) {
            [$method, $uri] = $entry;
            $payload = $entry[2] ?? [];
            $resp = $this->actingAs($unprivileged, 'sanctum')->json($method, $uri, $payload);
            $this->assertSame(
                403,
                $resp->getStatusCode(),
                "Expected 403 for view_dashboard-only staff on {$method} {$uri}, got {$resp->getStatusCode()}"
            );
        }

        // Positive cross-checks on newly exercised groups
        $b2bStaff = $this->createStaff(['manage_b2b_accounts']);
        $this->actingAs($b2bStaff, 'sanctum')->getJson('/api/v1/admin/ecomercenext/b2b')->assertOk();
        $this->actingAs($b2bStaff, 'sanctum')->postJson('/api/v1/admin/ecomercenext/rfqs', [])->assertStatus(403);

        $affStaff = $this->createStaff(['view_affiliate_users']);
        $this->actingAs($affStaff, 'sanctum')->getJson('/api/v1/admin/marketing/affiliate')->assertOk();
        $this->actingAs($affStaff, 'sanctum')->putJson('/api/v1/admin/marketing/affiliate/config', [])->assertStatus(403);

        $clubStaff = $this->createStaff(['view_users_club_points']);
        $this->actingAs($clubStaff, 'sanctum')->getJson('/api/v1/admin/marketing/club-points')->assertOk();
        $this->actingAs($clubStaff, 'sanctum')->postJson('/api/v1/admin/marketing/club-points/award', [])->assertStatus(403);
    }
}
