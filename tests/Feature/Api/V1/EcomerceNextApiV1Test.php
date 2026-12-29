<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class EcomerceNextApiV1Test extends TestCase
{
    use DatabaseTransactions;
    public function test_bootstrap_endpoint_returns_expected_contract(): void
    {
        $response = $this->getJson('/api/v1/bootstrap');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'success',
                'message',
                'data' => [
                    'site',
                    'locale',
                    'languages',
                    'currency',
                    'currencies',
                    'feature_flags',
                    'top_banners',
                    'mega_categories',
                    'counts',
                ],
            ]);
    }

    public function test_homepage_endpoint_returns_dynamic_sections(): void
    {
        $response = $this->getJson('/api/v1/homepage');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'success',
                'data' => ['sections'],
            ]);

        $sections = $response->json('data.sections');
        $this->assertIsArray($sections);
        $this->assertGreaterThan(0, count($sections));
    }

    public function test_vehicle_makes_categories_brands_and_search_endpoints(): void
    {
        $this->getJson('/api/v1/vehicles/makes')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/categories')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/brands')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/products/search?per_page=5')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['success', 'data', 'meta' => ['total', 'current_page', 'last_page']]);
    }

    public function test_public_geo_deals_coupons_shops_and_compare_endpoints(): void
    {
        $this->getJson('/api/v1/geo/countries')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/todays-deal')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/coupons')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/shops')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/products/compare')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_b2b_quick_order_samples_and_cart_summary(): void
    {
        $this->getJson('/api/v1/b2b/quick-order/samples')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['items', 'count', 'summary']]);

        $this->getJson('/api/v1/checkout/summary')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['cart', 'payment_methods']]);
    }

    public function test_protected_role_dashboards_return_json_401_for_guests(): void
    {
        $this->getJson('/api/v1/customer/dashboard')
            ->assertStatus(401)
            ->assertJsonPath('success', false);

        $this->getJson('/api/v1/seller/dashboard')
            ->assertStatus(401)
            ->assertJsonPath('success', false);

        $this->getJson('/api/v1/admin/dashboard')
            ->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_authenticated_admin_extended_endpoints_return_ok(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        if (!$admin) {
            $this->markTestSkipped('No admin user seeded in database.');
        }

        $endpoints = [
            '/api/v1/admin/dashboard',
            '/api/v1/admin/orders',
            '/api/v1/admin/products',
            '/api/v1/admin/attributes',
            '/api/v1/admin/reviews',
            '/api/v1/admin/shipping',
            '/api/v1/admin/payments',
            '/api/v1/admin/blogs',
            '/api/v1/admin/support',
            '/api/v1/admin/uploads',
            '/api/v1/admin/languages',
            '/api/v1/admin/addons',
            '/api/v1/admin/coupons',
            '/api/v1/admin/pages',
            '/api/v1/admin/subscribers',
            '/api/v1/admin/staff',
            '/api/v1/admin/roles',
            '/api/v1/admin/settings',
            '/api/v1/admin/reports/summary',
            '/api/v1/admin/ecomercenext/b2b-accounts',
            '/api/v1/admin/ecomercenext/rfqs',
            '/api/v1/admin/ecomercenext/homepage-sections',
        ];

        foreach ($endpoints as $uri) {
            $this->actingAs($admin, 'sanctum')
                ->getJson($uri)
                ->assertOk()
                ->assertJsonPath('success', true);
        }
    }

    public function test_authenticated_customer_extended_endpoints_return_ok(): void
    {
        $customer = User::where('user_type', 'customer')->first() ?: User::first();
        if (!$customer) {
            $this->markTestSkipped('No user seeded in database.');
        }

        foreach ([
            '/api/v1/customer/dashboard',
            '/api/v1/customer/wallet',
            '/api/v1/customer/refunds',
            '/api/v1/customer/followed-sellers',
            '/api/v1/customer/affiliate',
            '/api/v1/customer/wishlists',
            '/api/v1/customer/addresses',
        ] as $uri) {
            $this->actingAs($customer, 'sanctum')
                ->getJson($uri)
                ->assertOk()
                ->assertJsonPath('success', true);
        }
    }

    public function test_authenticated_seller_extended_endpoints_return_ok(): void
    {
        $seller = User::where('user_type', 'seller')->first() ?: User::where('user_type', 'admin')->first();
        if (!$seller) {
            $this->markTestSkipped('No seller/admin user seeded in database.');
        }

        foreach ([
            '/api/v1/seller/dashboard',
            '/api/v1/seller/products',
            '/api/v1/seller/orders',
            '/api/v1/seller/conversations',
            '/api/v1/seller/support-tickets',
            '/api/v1/seller/notifications',
            '/api/v1/seller/verification',
            '/api/v1/seller/profile',
            '/api/v1/seller/pos/products',
            '/api/v1/seller/packages',
        ] as $uri) {
            $this->actingAs($seller, 'sanctum')
                ->getJson($uri)
                ->assertOk()
                ->assertJsonPath('success', true);
        }
    }
}
