<?php

namespace Tests\Feature\Api\V1;

use App\Models\Upload;
use App\Models\User;
use App\Support\MediaUrl;
use App\Support\Settings;
use App\Support\Translator;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Mockery;
use Tests\TestCase;

class Phase1LegacyIndependenceTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $userType = 'customer'): User
    {
        $u = new User();
        $u->name = ucfirst($userType) . ' ' . Str::random(5);
        $u->email = $userType . '_' . Str::lower(Str::random(10)) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = $userType;
        $u->email_verified_at = null;
        $u->banned = 0;
        $u->balance = 0;
        $u->save();

        return $u->fresh();
    }

    public function test_independent_support_facades_work_without_legacy_helpers(): void
    {
        // 1. Settings::set / get / bool / int / float / string / flush
        $key = 'phase1_test_setting_' . Str::lower(Str::random(6));
        Settings::set($key, '42.5');
        $this->assertSame('42.5', Settings::string($key));
        $this->assertSame(42, Settings::int($key));
        $this->assertSame(42.5, Settings::float($key));
        $this->assertSame('fallback', Settings::string('nonexistent_' . Str::random(8), 'fallback'));

        $boolKey = 'phase1_bool_' . Str::lower(Str::random(6));
        Settings::set($boolKey, true);
        $this->assertTrue(Settings::bool($boolKey));

        // 2. MediaUrl::forPath / forUpload / placeholder / traversal rejection
        $this->assertNull(MediaUrl::forPath('uploads/../../.env'));
        $this->assertSame('https://cdn.example.com/a.png', MediaUrl::forPath('https://cdn.example.com/a.png'));
        $this->assertStringContainsString('uploads/all/test.png', (string) MediaUrl::forPath('uploads/all/test.png'));
        $this->assertStringContainsString('placeholder.jpg', MediaUrl::placeholder());

        $upload = Upload::create([
            'file_original_name' => 'sample',
            'file_name' => 'uploads/all/sample_media.png',
            'user_id' => $this->createUser('admin')->id,
            'file_size' => 100,
            'extension' => 'png',
            'type' => 'image',
        ]);
        MediaUrl::flush();
        $this->assertStringContainsString('uploads/all/sample_media.png', (string) MediaUrl::forUpload($upload->id));
        $this->assertStringContainsString('uploads/all/sample_media.png', (string) MediaUrl::forUpload($upload->id . ',999999'));

        // 3. Translator::get with placeholder replacement
        $msg = Translator::get('Hello :name', 'en', ['name' => 'Prince']);
        $this->assertStringContainsString('Prince', $msg);
        $this->assertNotEmpty(Translator::locale());
    }

    public function test_active_web_routes_use_independent_v1_controllers_not_legacy_controllers(): void
    {
        $expected = [
            'download_attachment' => 'App\Http\Controllers\Api\V1\MediaDownloadController@download',
            'social.login' => 'App\Http\Controllers\Api\V1\SocialAuthController@redirectToProvider',
            'social.callback' => 'App\Http\Controllers\Api\V1\SocialAuthController@handleProviderCallback',
            'verification.resend' => 'App\Http\Controllers\Api\V1\EmailVerificationController@resend',
            'email.verification.confirmation' => 'App\Http\Controllers\Api\V1\EmailVerificationController@confirm',
        ];

        foreach ($expected as $name => $action) {
            $route = Route::getRoutes()->getByName($name);
            $this->assertNotNull($route, "Named route [{$name}] must remain registered.");
            $this->assertSame($action, $route->getActionName());
        }
    }

    public function test_independent_social_auth_controller_enforces_admin_block_and_verified_email_linking(): void
    {
        $admin = $this->createUser('admin');
        $customerUnverified = $this->createUser('customer');
        $customerVerified = $this->createUser('customer');

        $makeSocial = static function (string $id, string $email, array $raw): object {
            $u = new \stdClass();
            $u->id = $id;
            $u->email = $email;
            $u->name = 'Social Test';
            $u->token = 'tok-123';
            $u->user = $raw;
            return $u;
        };

        // 1. Admin rejected even with verified email
        $provider1 = Mockery::mock();
        $provider1->shouldReceive('stateless')->andReturnSelf();
        $provider1->shouldReceive('user')->andReturn($makeSocial('g-admin-1', $admin->email, ['email_verified' => true]));
        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider1);

        $this->get('/social-login/google/callback')->assertRedirect();
        $this->assertGuest('web');
        $this->assertNull($admin->fresh()->provider_id);

        // 2. Existing customer with unverified email claim rejected
        $provider2 = Mockery::mock();
        $provider2->shouldReceive('stateless')->andReturnSelf();
        $provider2->shouldReceive('user')->andReturn($makeSocial('g-cust-unv', $customerUnverified->email, ['email_verified' => false]));
        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider2);

        $this->get('/social-login/google/callback')->assertRedirect();
        $this->assertGuest('web');
        $this->assertNull($customerUnverified->fresh()->provider_id);

        // 3. Existing customer with verified email claim succeeds and links provider_id
        $provider3 = Mockery::mock();
        $provider3->shouldReceive('stateless')->andReturnSelf();
        $provider3->shouldReceive('user')->andReturn($makeSocial('g-cust-ok', $customerVerified->email, ['email_verified' => true]));
        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider3);

        $this->get('/social-login/google/callback')->assertRedirect();
        $this->assertAuthenticatedAs($customerVerified->fresh(), 'web');
        $this->assertSame('g-cust-ok', $customerVerified->fresh()->provider_id);
    }

    public function test_independent_email_verification_controller_is_single_use_and_never_bypasses_admin_2fa(): void
    {
        // 1. Invalid code does not crash (fixes legacy null user_type crash)
        $this->get('/verification-confirmation/nonexistent-code-999')->assertRedirect();
        $this->assertGuest('web');

        // 2. Valid customer code verifies email, clears verification_code, and logs in
        $customer = $this->createUser('customer');
        $customer->verification_code = 'VERIFY_CUST_' . Str::random(8);
        $customer->save();

        $this->get('/verification-confirmation/' . $customer->verification_code)->assertRedirect();
        $customer->refresh();
        $this->assertNotNull($customer->email_verified_at);
        $this->assertNull($customer->verification_code);
        $this->assertAuthenticatedAs($customer, 'web');

        // 3. Admin verification verifies email WITHOUT auto-logging in (preserves 2FA gate)
        auth()->logout();
        $admin = $this->createUser('admin');
        $admin->verification_code = 'VERIFY_ADMIN_' . Str::random(8);
        $admin->save();

        $this->get('/verification-confirmation/' . $admin->verification_code)->assertRedirect();
        $admin->refresh();
        $this->assertNotNull($admin->email_verified_at);
        $this->assertNull($admin->verification_code);
        $this->assertGuest('web');
    }

    public function test_media_download_controller_blocks_traversal_and_missing_files_cleanly(): void
    {
        $this->get('/aiz-uploader/download/99999999')->assertStatus(404);
        $this->get('/aiz-uploader/download/not-a-number')->assertStatus(404);

        $bad = Upload::create([
            'file_original_name' => 'env',
            'file_name' => 'uploads/../../.env',
            'user_id' => $this->createUser('admin')->id,
            'file_size' => 10,
            'extension' => 'env',
            'type' => 'document',
        ]);
        $this->get('/aiz-uploader/download/' . $bad->id)->assertStatus(404);
    }
}
