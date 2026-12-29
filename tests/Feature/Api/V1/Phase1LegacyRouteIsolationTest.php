<?php

namespace Tests\Feature\Api\V1;

use App\Services\PaymentGatewayService;
use Illuminate\Contracts\Console\Kernel;
use Tests\TestCase;

class Phase1LegacyRouteIsolationTest extends TestCase
{
    private function bootIsolatedRouterWithFlags(string $v2Flag, string $legacyWebFlag): array
    {
        $prevV2 = getenv('ENABLE_V2_MOBILE_API');
        $prevWeb = getenv('ENABLE_LEGACY_WEB_ROUTES');

        putenv("ENABLE_V2_MOBILE_API={$v2Flag}");
        putenv("ENABLE_LEGACY_WEB_ROUTES={$legacyWebFlag}");
        $_ENV['ENABLE_V2_MOBILE_API'] = $v2Flag;
        $_ENV['ENABLE_LEGACY_WEB_ROUTES'] = $legacyWebFlag;
        $_SERVER['ENABLE_V2_MOBILE_API'] = $v2Flag;
        $_SERVER['ENABLE_LEGACY_WEB_ROUTES'] = $legacyWebFlag;

        try {
            $isolatedApp = require base_path('bootstrap/app.php');
            $isolatedApp->make(Kernel::class)->bootstrap();

            return array_map(
                fn ($route) => ltrim($route->uri(), '/'),
                $isolatedApp->make('router')->getRoutes()->getRoutes()
            );
        } finally {
            if ($prevV2 === false) {
                putenv('ENABLE_V2_MOBILE_API');
                unset($_ENV['ENABLE_V2_MOBILE_API'], $_SERVER['ENABLE_V2_MOBILE_API']);
            } else {
                putenv("ENABLE_V2_MOBILE_API={$prevV2}");
                $_ENV['ENABLE_V2_MOBILE_API'] = $prevV2;
                $_SERVER['ENABLE_V2_MOBILE_API'] = $prevV2;
            }

            if ($prevWeb === false) {
                putenv('ENABLE_LEGACY_WEB_ROUTES');
                unset($_ENV['ENABLE_LEGACY_WEB_ROUTES'], $_SERVER['ENABLE_LEGACY_WEB_ROUTES']);
            } else {
                putenv("ENABLE_LEGACY_WEB_ROUTES={$prevWeb}");
                $_ENV['ENABLE_LEGACY_WEB_ROUTES'] = $prevWeb;
                $_SERVER['ENABLE_LEGACY_WEB_ROUTES'] = $prevWeb;
            }
        }
    }

    public function test_default_legacy_route_config_preserves_existing_behavior(): void
    {
        $this->assertTrue(config('legacy.enable_v2_mobile_api'));
        $this->assertTrue(config('legacy.enable_legacy_web_routes'));

        $this->get('/')
            ->assertOk()
            ->assertJsonStructure(['status', 'service', 'api_v1', 'frontend_url'])
            ->assertJsonPath('status', 'ok');

        $this->get('/refresh-csrf')
            ->assertOk()
            ->assertJsonStructure(['csrf_token']);

        $this->getJson('/api/v1/bootstrap')->assertOk();

        $uris = array_map(
            fn ($route) => ltrim($route->uri(), '/'),
            app('router')->getRoutes()->getRoutes()
        );

        $this->assertContains('api/v2/languages', $uris);
        $this->assertContains('api/v2/seller/dashboard/dashboard-counters', $uris);
        $this->assertContains('api/v2/seller/orders', $uris);
        $this->assertContains('paypal/payment/done', $uris);
        $this->assertContains('sslcommerz/success', $uris);
    }

    public function test_disabling_v2_mobile_api_unregisters_v2_routes_while_preserving_v1_and_web(): void
    {
        $uris = $this->bootIsolatedRouterWithFlags('false', 'true');

        $v2Routes = array_filter($uris, fn ($u) => str_starts_with($u, 'api/v2'));
        $this->assertCount(0, $v2Routes, 'Expected zero /api/v2 routes when ENABLE_V2_MOBILE_API=false');

        // Active V1 routes stay fully registered
        $this->assertContains('api/v1/bootstrap', $uris);
        $this->assertContains('api/v1/payments/callback/{gateway}', $uris);
        $this->assertContains('api/v1/customer/dashboard', $uris);
        $this->assertContains('api/v1/seller/dashboard', $uris);
        $this->assertContains('api/v1/admin/dashboard', $uris);

        // Active web routes stay registered
        $this->assertContains('', $uris);
        $this->assertContains('refresh-csrf', $uris);
        $this->assertContains('invoice/{order_id}', $uris);
        $this->assertContains('social-login/redirect/{provider}', $uris);
    }

    public function test_disabling_legacy_web_routes_unregisters_legacy_payments_while_preserving_active_routes(): void
    {
        $uris = $this->bootIsolatedRouterWithFlags('true', 'false');

        // Legacy Blade payment routes must be unregistered
        foreach ([
            'paypal/payment/done',
            'paypal/payment/cancel',
            'stripe/success',
            'stripe/cancel',
            'sslcommerz/success',
            'sslcommerz/ipn',
            'bkash/callback',
            'nagad/callback',
            'paystack/payment/callback',
            'authorizenet/cardtype',
        ] as $legacyUri) {
            $this->assertNotContains($legacyUri, $uris, "Expected {$legacyUri} to be disabled when ENABLE_LEGACY_WEB_ROUTES=false");
        }

        // Active headless web routes must remain registered
        foreach ([
            '',
            'refresh-csrf',
            'invoice/{order_id}',
            'aiz-uploader/download/{id}',
            'social-login/redirect/{provider}',
            'social-login/{provider}/callback',
            'apple-callback',
            'email/resend',
            'verification-confirmation/{code}',
        ] as $activeWebUri) {
            $this->assertContains($activeWebUri, $uris, "Active web route {$activeWebUri} must remain enabled");
        }

        // Active V1 payment callback route must remain registered
        $this->assertContains('api/v1/payments/callback/{gateway}', $uris);
    }

    public function test_all_five_active_online_gateways_remain_reachable_on_v1_callback(): void
    {
        $this->assertSame(
            ['sslcommerz', 'bkash', 'nagad', 'stripe', 'paypal'],
            PaymentGatewayService::ONLINE_GATEWAYS
        );

        foreach (PaymentGatewayService::ONLINE_GATEWAYS as $gateway) {
            $response = $this->get("/api/v1/payments/callback/{$gateway}?outcome=cancel");
            $this->assertNotEquals(404, $response->status(), "Active gateway {$gateway} must not 404 on V1 callback");
        }

        $this->get('/api/v1/payments/callback/unsupported_gateway')->assertNotFound();
    }

    public function test_mounted_routes_contain_zero_closures_for_route_cache_compatibility(): void
    {
        $closures = [];
        foreach (app('router')->getRoutes()->getRoutes() as $route) {
            if ($route->getActionName() === 'Closure') {
                $closures[] = $route->uri();
            }
        }

        $this->assertSame([], $closures, 'Closure routes prevent `php artisan route:cache` from succeeding');
    }
}
