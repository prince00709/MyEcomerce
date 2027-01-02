<?php

namespace Tests\Feature\Api\V1;

use App\Models\AI\AiFeatureSetting;
use App\Models\Product;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\CommerceSafetyService;
use App\Services\AI\Reports\ReportSchemaCatalogService;
use App\Services\AI\Tools\AiCatalogToolService;
use App\Services\AI\Tools\AiCompatibilityToolService;
use App\Services\ModuleManager;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Phase2CleanupTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ModuleManager::clearCache();
        AiConfigService::clearCache();
        parent::tearDown();
    }

    public function test_active_database_is_isolated_test_database(): void
    {
        $dbName = (string) config('database.connections.' . config('database.default') . '.database');
        $this->assertNotSame('db_ecommerce', $dbName);
        $this->assertStringEndsWith('_test', $dbName);
    }

    public function test_gpl_packages_and_removed_legacy_classes_do_not_exist(): void
    {
        $composerJson = json_decode((string) file_get_contents(base_path('composer.json')), true);
        $composerLock = json_decode((string) file_get_contents(base_path('composer.lock')), true);

        $require = array_keys($composerJson['require'] ?? []);
        $this->assertNotContains('myfatoorah/laravel-package', $require);
        $this->assertNotContains('enshrined/svg-sanitize', $require);

        $lockNames = array_map(
            static fn (array $pkg): string => (string) ($pkg['name'] ?? ''),
            array_merge($composerLock['packages'] ?? [], $composerLock['packages-dev'] ?? [])
        );
        $this->assertNotContains('myfatoorah/laravel-package', $lockNames);
        $this->assertNotContains('myfatoorah/library', $lockNames);
        $this->assertNotContains('enshrined/svg-sanitize', $lockNames);

        // Removed MyFatoorah, Vehicle, and Automotive AI classes
        $removedClasses = [
            \App\Http\Controllers\MyFatoorahController::class,
            \App\Http\Controllers\Payment\MyfatoorahController::class,
            \App\Http\Controllers\Api\V2\MyfatoorahController::class,
            \App\Http\Controllers\Api\V1\VehicleController::class,
            \App\Http\Controllers\VehicleMakeController::class,
            \App\Models\VehicleMake::class,
            \App\Models\VehicleModel::class,
            \App\Models\VehicleYear::class,
            \App\Models\VehicleEngine::class,
            \App\Models\ProductVehicleFitment::class,
            \App\Services\AI\AutomotiveSafetyService::class,
            \App\Services\AI\Tools\AiGarageToolService::class,
        ];

        foreach ($removedClasses as $class) {
            $this->assertFalse(class_exists($class), "Removed class still exists: {$class}");
        }
    }

    public function test_removed_myfatoorah_vehicle_and_garage_routes_are_not_accessible(): void
    {
        $this->getJson('/myfatoorah')->assertStatus(404);
        $this->getJson('/myfatoorah/callback')->assertStatus(404);

        // When ENABLE_V2_MOBILE_API=true, unmatched /api/* requests hit the legacy V2 fallback
        // (EnsureSystemKey returns result=false or LegacyRouteHelperController returns success=false, status=404).
        foreach (['/api/v1/vehicles/makes', '/api/v1/ai/garages/recommend'] as $removedApiUri) {
            $resp = $this->getJson($removedApiUri);
            if ($resp->getStatusCode() !== 404) {
                $json = $resp->json();
                $this->assertTrue(
                    ($json['success'] ?? null) === false || ($json['result'] ?? null) === false,
                    "Expected removed route {$removedApiUri} to fail via 404 or V2 fallback, got: " . $resp->getContent()
                );
            }
        }

        $registeredUris = collect(\Illuminate\Support\Facades\Route::getRoutes()->getRoutes())
            ->map(static fn ($route): string => ltrim($route->uri(), '/'))
            ->all();

        foreach ($registeredUris as $uri) {
            $this->assertStringNotContainsString('myfatoorah', strtolower($uri));
            $this->assertStringNotContainsString('vehicles', strtolower($uri));
            $this->assertStringNotContainsString('garages/recommend', strtolower($uri));
        }

        $admin = User::where('user_type', 'admin')->first();
        if ($admin) {
            $adminVehicleResp = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/vehicles/makes');
            if (!in_array($adminVehicleResp->getStatusCode(), [404, 405], true)) {
                $json = $adminVehicleResp->json();
                $this->assertTrue(
                    ($json['success'] ?? null) === false || ($json['result'] ?? null) === false,
                    'Expected removed admin vehicle route to fail, got: ' . $adminVehicleResp->getContent()
                );
            }
        }
    }

    public function test_b2b_registration_accepts_international_and_saudi_countries_dynamically(): void
    {
        $bdEmail = 'intl.b2b.' . uniqid() . '@example.com';
        $bdResp = $this->postJson('/api/v1/auth/register-b2b', [
            'name' => 'Dhaka Retail Buyer',
            'email' => $bdEmail,
            'phone' => '+8801711000001',
            'password' => 'SecurePass#2026',
            'password_confirmation' => 'SecurePass#2026',
            'company_name' => 'Dhaka Trade House',
            'commercial_registration_no' => 'BD-REG-9001',
            'vat_number' => 'BIN-123456789',
            'business_type' => 'corporate',
            'country' => 'Bangladesh',
            'city' => 'Dhaka',
            'address' => 'Gulshan Avenue',
        ]);

        $bdResp->assertCreated()
            ->assertJsonPath('success', true);

        $bdUser = User::where('email', $bdEmail)->first();
        $this->assertNotNull($bdUser);
        $this->assertSame('Bangladesh', $bdUser->country);
        $this->assertSame('+8801711000001', $bdUser->phone);
        $this->assertSame('corporate', $bdUser->business_type);

        // Saudi Arabia remains selectable when explicitly submitted
        $saEmail = 'sa.b2b.' . uniqid() . '@example.com';
        $saResp = $this->postJson('/api/v1/auth/register-b2b', [
            'name' => 'Riyadh Buyer',
            'email' => $saEmail,
            'phone' => '+966501234567',
            'password' => 'SecurePass#2026',
            'password_confirmation' => 'SecurePass#2026',
            'company_name' => 'Gulf General Trading',
            'commercial_registration_no' => 'CR-1010123456',
            'business_type' => 'wholesaler',
            'country' => 'Saudi Arabia',
            'city' => 'Riyadh',
        ]);

        $saResp->assertCreated()
            ->assertJsonPath('success', true);

        $saUser = User::where('email', $saEmail)->first();
        $this->assertNotNull($saUser);
        $this->assertSame('Saudi Arabia', $saUser->country);
    }

    public function test_checkout_summary_uses_international_keys_instead_of_ksa_hardcoding(): void
    {
        $customer = User::where('user_type', 'customer')->first();
        if (!$customer) {
            $customer = User::create([
                'name' => 'Checkout Summary Customer',
                'email' => 'checkout.summary.' . uniqid() . '@example.com',
                'password' => Hash::make('Secret#1234'),
                'user_type' => 'customer',
                'email_verified_at' => now(),
            ]);
        }

        $resp = $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/checkout/summary');

        $resp->assertOk()
            ->assertJsonPath('success', true);

        $data = $resp->json('data') ?? [];
        $this->assertArrayHasKey('default_states', $data);
        $this->assertArrayNotHasKey('ksa_states', $data);

        $providerCodes = array_map(
            static fn (array $p): string => (string) ($p['code'] ?? ''),
            $data['shipping_providers'] ?? []
        );
        $this->assertNotContains('local_ksa', $providerCodes);
    }

    public function test_ai_services_are_general_ecommerce_and_protect_sensitive_fields(): void
    {
        $safety = app(CommerceSafetyService::class);
        $eval = $safety->evaluate('Find running shoes under 100 USD', 'en');
        $this->assertFalse($eval['triggered']);
        $this->assertSame('none', $eval['severity']);

        $catalogTool = app(AiCatalogToolService::class);
        $results = $catalogTool->searchGroundedProducts(['product'], ['max_price' => 100000], null, 3);
        $this->assertIsArray($results);

        $product = Product::where('published', 1)->first();
        if ($product) {
            $compat = app(AiCompatibilityToolService::class)->evaluateProductCompatibility($product);
            $this->assertContains($compat['status'], [
                AiCompatibilityToolService::STATUS_COMPATIBLE,
                AiCompatibilityToolService::STATUS_COMPLEMENTARY,
                AiCompatibilityToolService::STATUS_UNKNOWN,
            ]);
            $this->assertArrayHasKey('bundles', $compat);
        }

        $schemaCatalog = app(ReportSchemaCatalogService::class);
        $entities = $schemaCatalog->getActiveCatalog()->pluck('entity_key')->all();
        $this->assertNotContains('garages', $entities);
        $this->assertNotContains('service_bookings', $entities);

        $sensitive = ReportSchemaCatalogService::SENSITIVE_COLUMN_DENYLIST;
        $this->assertContains('two_factor_secret', $sensitive);
        $this->assertContains('two_factor_recovery_codes', $sensitive);
        $this->assertContains('password', $sensitive);
    }

    public function test_unified_per_module_ai_switchboard_syncs_and_enforces_routes(): void
    {
        ModuleManager::syncRegistry();
        $aiConfig = app(AiConfigService::class);

        $expectedAiSubModules = [
            'ai.assistant',
            'ai.visual_search',
            'ai.compatibility',
            'ai.comparison',
            'ai.voice',
            'ai.multilingual',
            'ai.reports',
        ];

        foreach ($expectedAiSubModules as $moduleKey) {
            $row = DB::table('modules')->where('key', $moduleKey)->first();
            $this->assertNotNull($row, "Expected AI sub-module {$moduleKey} to be registered.");
            $this->assertSame('ai', $row->parent_key);
        }

        // Enable master AI and assistant first
        $aiConfig->setSetting('ai_enabled', true, 'boolean', 'general');
        ModuleManager::toggle('ai', true);
        ModuleManager::toggle('ai.assistant', true);
        ModuleManager::toggle('ai.comparison', true);
        ModuleManager::toggle('ai.reports', true);

        $this->assertTrue($aiConfig->isMasterEnabled());
        $this->assertTrue($aiConfig->isFeatureEnabled('ai_shopping_assistant'));
        $this->assertTrue($aiConfig->isFeatureEnabled('ai_product_comparison'));

        // Turning off ai.comparison via ModuleManager disables feature + blocks comparison endpoint
        $offComp = ModuleManager::toggle('ai.comparison', false);
        $this->assertTrue($offComp['success']);
        $this->assertFalse(ModuleManager::isEnabled('ai.comparison'));
        $this->assertFalse($aiConfig->isFeatureEnabled('ai_product_comparison'));

        $this->postJson('/api/v1/ai/compare/explain', ['product_ids' => [1, 2]])
            ->assertStatus(403)
            ->assertJsonPath('code', 'MODULE_DISABLED');

        // Other AI sub-modules remain enabled independently
        $this->assertTrue(ModuleManager::isEnabled('ai.assistant'));
        $this->assertTrue($aiConfig->isFeatureEnabled('ai_shopping_assistant'));

        // Turning off master AI cascades to all AI sub-modules
        $offMaster = ModuleManager::toggle('ai', false);
        $this->assertTrue($offMaster['success']);
        $this->assertFalse($aiConfig->isMasterEnabled());
        $this->assertFalse(ModuleManager::isEnabled('ai.assistant'));
        $this->assertFalse(ModuleManager::isEnabled('ai.reports'));

        $this->getJson('/api/v1/ai/status')
            ->assertStatus(403)
            ->assertJsonPath('code', 'MODULE_DISABLED');

        // Turning master AI back ON restores previously enabled children (ai.assistant ON, ai.comparison still OFF)
        $onMaster = ModuleManager::toggle('ai', true);
        $this->assertTrue($onMaster['success']);
        $this->assertTrue(ModuleManager::isEnabled('ai.assistant'));
        $this->assertFalse(ModuleManager::isEnabled('ai.comparison'));

        // Turning ai.comparison back ON restores it
        ModuleManager::toggle('ai.comparison', true);
        $this->assertTrue(ModuleManager::isEnabled('ai.comparison'));
        $this->assertTrue($aiConfig->isFeatureEnabled('ai_product_comparison'));
    }

    public function test_unprivileged_customer_cannot_access_admin_ai_endpoints(): void
    {
        ModuleManager::syncRegistry();
        ModuleManager::toggle('ai', true);
        ModuleManager::toggle('ai.reports', true);

        $customer = User::create([
            'name' => 'Regular Customer',
            'email' => 'ai.rbac.customer.' . uniqid() . '@example.com',
            'password' => Hash::make('Secret#1234'),
            'user_type' => 'customer',
            'email_verified_at' => now(),
        ]);

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/admin/ai/features')
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/admin/ai/reports/meta')
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->patchJson('/api/v1/admin/ai/master-toggle', ['enabled' => false])
            ->assertStatus(403);
    }

    public function test_admin_ai_master_toggle_avoids_self_lockout_while_blocking_storefront_execution(): void
    {
        ModuleManager::syncRegistry();
        $aiConfig = app(AiConfigService::class);
        $admin = User::where('user_type', 'admin')->first();
        $this->assertNotNull($admin, 'Expected seeded admin user in test database.');

        $customer = User::create([
            'name' => 'Non-Admin Customer',
            'email' => 'ai.toggle.customer.' . uniqid() . '@example.com',
            'password' => Hash::make('Secret#1234'),
            'user_type' => 'customer',
            'email_verified_at' => now(),
        ]);

        // 1. Authorized admin can access dashboard when AI is ON
        ModuleManager::toggle('ai', true);
        $aiConfig->setSetting('ai_enabled', true, 'boolean', 'general');
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ai/dashboard')
            ->assertOk()
            ->assertJsonPath('data.master_enabled', true);

        // 2. Authorized admin can turn AI OFF via master-toggle
        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/ai/master-toggle', ['enabled' => false])
            ->assertOk()
            ->assertJsonPath('data.master_enabled', false);

        // 3. Customer-facing AI execution is blocked when AI is OFF
        $this->getJson('/api/v1/ai/status')
            ->assertStatus(403)
            ->assertJsonPath('code', 'MODULE_DISABLED');
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/ai/conversations', ['title' => 'Blocked Chat'])
            ->assertStatus(403)
            ->assertJsonPath('code', 'MODULE_DISABLED');

        // 4. Authorized admin can STILL access AI dashboard when AI is OFF (no self-lockout)
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ai/dashboard')
            ->assertOk()
            ->assertJsonPath('data.master_enabled', false);

        // 5. Unauthorized user STILL cannot access admin AI endpoints when OFF
        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/admin/ai/dashboard')
            ->assertStatus(403);
        $this->actingAs($customer, 'sanctum')
            ->patchJson('/api/v1/admin/ai/master-toggle', ['enabled' => true])
            ->assertStatus(403);

        // 6. Authorized admin can turn AI ON again from the same master-toggle endpoint
        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/ai/master-toggle', ['enabled' => true])
            ->assertOk()
            ->assertJsonPath('data.master_enabled', true);

        $this->assertTrue($aiConfig->isMasterEnabled());
    }

    public function test_report_intent_timezone_uses_user_or_app_timezone_and_falls_back_to_utc(): void
    {
        $service = app(\App\Services\AI\Reports\ReportIntentService::class);

        $this->assertSame('Asia/Dhaka', $service->resolveReportTimezone('Asia/Dhaka'));

        config(['app.timezone' => 'America/New_York']);
        $this->assertSame('America/New_York', $service->resolveReportTimezone());
        $this->assertSame('America/New_York', $service->resolveReportTimezone('Invalid/Timezone'));

        config(['app.timezone' => 'Not/A_Valid_Zone']);
        $this->assertSame('UTC', $service->resolveReportTimezone());

        config(['app.timezone' => '']);
        $this->assertSame('UTC', $service->resolveReportTimezone());
    }

    public function test_checkout_international_phone_and_dynamic_country_resolution(): void
    {
        // Clear any default_phone_code override during test
        DB::table('business_settings')->where('type', 'default_phone_code')->delete();
        \App\Support\Settings::flush();

        // Bangladesh numbers
        $this->assertSame('+8801711000001', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('01711000001', 'BD'));
        $this->assertSame('+8801711000001', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('+880 1711-000001', 'BD'));
        $this->assertSame('+8801711000001', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('008801711000001', 'BD'));

        // Saudi Arabia numbers (optional supported market)
        $this->assertSame('+966501234567', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('0501234567', 'SA'));
        $this->assertSame('+966501234567', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('+966 50 123 4567', 'SA'));

        // International E.164 numbers
        $this->assertSame('+447700900123', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('+44 7700 900123', 'GB'));
        $this->assertSame('+14155552671', \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('001-415-555-2671', 'US'));

        // Missing or invalid country MUST NOT force +966
        $noCountry = \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('01711000001', null);
        $this->assertStringNotContainsString('+966', $noCountry);
        $this->assertSame('01711000001', $noCountry);

        $invalidCountry = \App\Http\Controllers\CheckoutController::normalizeInternationalPhone('01711000001', 'ZZ');
        $this->assertStringNotContainsString('+966', $invalidCountry);

        // Dynamic checkout default country resolution
        $defaultCountry = \App\Http\Controllers\CheckoutController::resolveDefaultCheckoutCountry();
        $this->assertNotNull($defaultCountry);
    }

    public function test_ai_dashboard_and_pricing_use_configurable_cost_currency(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        $this->assertNotNull($admin);

        $aiConfig = app(AiConfigService::class);
        $aiConfig->setSetting('ai_cost_currency_code', 'EUR', 'string', 'costs');
        $aiConfig->setSetting('ai_cost_currency_rate', 0.92, 'float', 'costs');

        // Insert a test usage record inside transaction (rolled back automatically)
        \App\Models\AI\AiUsageRecord::create([
            'usage_date' => now()->toDateString(),
            'provider_slug' => 'openai',
            'model_identifier' => 'gpt-4o-mini',
            'feature_key' => AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT,
            'requests_count' => 10,
            'success_count' => 10,
            'failed_count' => 0,
            'fallback_count' => 0,
            'total_tokens' => 5000,
            'estimated_cost_usd' => 10.0000,
            'estimated_cost_sar' => 37.5000,
            'total_duration_ms' => 1200,
        ]);

        $dash = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ai/dashboard')
            ->assertOk()
            ->assertJsonPath('data.cost_currency.code', 'EUR')
            ->assertJsonPath('data.kpis.cost_currency_code', 'EUR');

        $monthUsd = (float) $dash->json('data.kpis.month_cost_usd');
        $monthLocal = (float) $dash->json('data.kpis.month_cost_local');
        $this->assertGreaterThanOrEqual(10.0, $monthUsd);
        $this->assertEqualsWithDelta($monthUsd * 0.92, $monthLocal, 0.01);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ai/pricing')
            ->assertOk()
            ->assertJsonPath('data.cost_currency_code', 'EUR')
            ->assertJsonPath('data.cost_currency_rate', 0.92);
    }

    public function test_ai_system_seeder_runs_cleanly_with_general_commerce_defaults_on_test_db(): void
    {
        $seeder = new \Database\Seeders\AiSystemSeeder();
        $seeder->run();

        $seededKeys = AiFeatureSetting::pluck('feature_key')->all();
        $this->assertContains(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_VOICE_ASSISTANT, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT, $seededKeys);
        $this->assertContains(AiFeatureSetting::FEATURE_REPORT_GENERATOR, $seededKeys);
        $this->assertNotContains('ai_garage_recommendations', $seededKeys);

        // Verify cleaned demo seeders have zero references to deleted Vehicle models
        foreach ([
            base_path('database/seeders/EcomerceNextDemoSeeder.php'),
            base_path('database/seeders/PartsHubSeeder.php'),
            base_path('database/seeds/PartsHubSeeder.php'),
        ] as $seederFile) {
            if (file_exists($seederFile)) {
                $src = (string) file_get_contents($seederFile);
                $this->assertStringNotContainsString('VehicleMake', $src, "{$seederFile} still references VehicleMake");
                $this->assertStringNotContainsString('ProductVehicleFitment', $src, "{$seederFile} still references ProductVehicleFitment");
            }
        }
    }
}
