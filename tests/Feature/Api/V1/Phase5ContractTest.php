<?php

namespace Tests\Feature\Api\V1;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class Phase5ContractTest extends TestCase
{
    use DatabaseTransactions;

    public function test_auth_register_login_and_sanctum_me_contract(): void
    {
        // Sanctum starts the session only for stateful frontend requests.
        $this->withHeader('Referer', 'http://localhost:3000');

        $email = 'phase5-' . bin2hex(random_bytes(5)) . '@example.com';
        $password = 'Phase5Pass123';

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Phase 5 Tester',
            'email' => $email,
            'phone' => '0500000000',
            'password' => $password,
            'password_confirmation' => $password,
        ])
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', $email);

        $user = User::where('email', $email)->firstOrFail();

        $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => $password,
        ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', $email);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.email', $email);
    }

    public function test_catalog_cart_and_order_creation_contract(): void
    {
        $product = Product::where('published', 1)
            ->where('approved', 1)
            ->whereNull('archived_at')
            ->whereHas('stocks', fn ($query) => $query->where('qty', '>', 0))
            ->first();

        $this->assertNotNull($product, 'No published product with stock is available.');

        $this->getJson('/api/v1/products/' . $product->slug)
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.product.slug', $product->slug);

        // Create an isolated test customer (rolled back by DatabaseTransactions) so pre-existing
        // carts like cart #95 on seeded accounts are never touched or depended upon.
        $customer = User::create([
            'name' => 'Phase 5 Isolated Buyer',
            'email' => 'phase5-buyer-' . Str::lower(Str::random(8)) . '@example.com',
            'phone' => '0500000099',
            'password' => Hash::make('Password123!'),
            'user_type' => 'customer',
            'email_verified_at' => now(),
        ]);

        $this->actingAs($customer, 'sanctum');

        $this->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['items', 'count', 'summary']]);

        $this->getJson('/api/v1/checkout/summary')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['cart', 'payment_methods']]);

        $this->postJson('/api/v1/checkout/place-order', [])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->postJson('/api/v1/cart/items', [
            'product_id' => $product->id,
            'quantity' => 1,
        ])
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['items', 'count', 'summary']]);

        $this->postJson('/api/v1/checkout/place-order', [
            'payment_option' => 'cash_on_delivery',
            'shipping_address' => [
                'name' => $customer->name ?: 'Phase 5 Customer',
                'email' => $customer->email ?: 'phase5@example.com',
                'phone' => $customer->phone ?: '0500000000',
                'address' => 'Phase 5 Test Street',
                'country' => 'Saudi Arabia',
                'state' => 'Riyadh',
                'city' => 'Riyadh',
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['combined_order_id', 'order_codes', 'orders', 'grand_total']]);
    }

    public function test_admin_settings_get_put_and_clear_cache_contract(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        if (!$admin) {
            $this->markTestSkipped('No admin user seeded in database.');
        }

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/settings')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'settings' => ['FILESYSTEM_DRIVER', 'CACHE_DRIVER', 'SESSION_DRIVER'],
                    'system' => [
                        'php_version',
                        'laravel_version',
                        'cache_driver',
                        'filesystem_driver',
                        'mail_mailer',
                        'app_url',
                    ],
                ],
            ]);

        $envPath = base_path('.env');
        $originalEnv = is_file($envPath) ? file_get_contents($envPath) : null;

        try {
            $this->actingAs($admin, 'sanctum')
                ->putJson('/api/v1/admin/settings', [
                    'settings' => [
                        'FILESYSTEM_DRIVER' => 'local',
                        'CACHE_DRIVER' => 'file',
                        'SESSION_DRIVER' => 'file',
                    ],
                ])
                ->assertOk()
                ->assertJsonPath('success', true);

            $envAfter = (string) file_get_contents($envPath);
            $this->assertStringContainsString('FILESYSTEM_DRIVER="local"', $envAfter);
            $this->assertStringContainsString('CACHE_DRIVER="file"', $envAfter);
            $this->assertStringContainsString('CACHE_STORE="file"', $envAfter);
            $this->assertStringContainsString('SESSION_DRIVER="file"', $envAfter);
            $this->assertSame('local', \App\Models\BusinessSetting::where('type', 'FILESYSTEM_DRIVER')->value('value'));
            $this->assertSame('file', \App\Models\BusinessSetting::where('type', 'CACHE_DRIVER')->value('value'));
            $this->assertSame('file', \App\Models\BusinessSetting::where('type', 'SESSION_DRIVER')->value('value'));
        } finally {
            if ($originalEnv !== null) {
                file_put_contents($envPath, $originalEnv);
            }
            Artisan::call('config:clear');
        }

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/system/clear-cache')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_upload_endpoint_with_local_storage_and_customer_wallet_contract(): void
    {
        $uploader = User::whereIn('user_type', ['admin', 'staff'])->first()
            ?: User::where('user_type', 'customer')->first();
        if (!$uploader) {
            $this->markTestSkipped('No user available for upload test.');
        }

        $response = $this->actingAs($uploader, 'sanctum')
            ->post('/api/v1/uploads', [
                'file' => UploadedFile::fake()->image('phase5-upload.jpg', 320, 240),
            ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['id', 'file_name', 'url', 'extension', 'type']]);

        $relativePath = (string) $response->json('data.file_name');
        $fullPath = public_path($relativePath);
        $exists = $relativePath !== '' && is_file($fullPath);
        if ($exists) {
            @unlink($fullPath);
        }
        $this->assertTrue($exists, 'Uploaded file was not stored on the local disk.');

        $customer = User::where('user_type', 'customer')->first() ?: $uploader;

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/customer/wallet')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['balance', 'balance_formatted', 'transactions']]);
    }
}
