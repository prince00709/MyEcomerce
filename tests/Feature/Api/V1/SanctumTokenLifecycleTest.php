<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use App\Services\TokenLifecycleService;
use App\Services\TwoFactorAuthService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Socialite\Facades\Socialite;
use Mockery;
use Tests\TestCase;

class SanctumTokenLifecycleTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $userType = 'customer', string $password = 'Secret123!'): User
    {
        $u = new User();
        $u->name = ucfirst($userType) . ' ' . Str::random(5);
        $u->email = $userType . '_' . Str::lower(Str::random(10)) . '@example.test';
        $u->password = Hash::make($password);
        $u->user_type = $userType;
        $u->email_verified_at = now();
        $u->banned = 0;
        $u->balance = 0;
        $u->save();

        return $u->fresh();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    public function test_sanctum_config_enforces_finite_expiration_and_issued_tokens_carry_expires_at(): void
    {
        $expiration = config('sanctum.expiration');
        $this->assertIsInt($expiration);
        $this->assertGreaterThan(0, $expiration);

        $user = $this->createUser('customer');
        $service = app(TokenLifecycleService::class);
        $issued = $service->issueToken($user, 'Mobile App');

        $this->assertNotNull($issued->accessToken->expires_at);
        $this->assertTrue($issued->accessToken->expires_at->isFuture());

        // Valid token authenticates cleanly
        $this->withHeader('Authorization', 'Bearer ' . $issued->plainTextToken)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);
    }

    public function test_expired_sanctum_token_is_rejected_with_401(): void
    {
        $user = $this->createUser('customer');
        $service = app(TokenLifecycleService::class);
        $issued = $service->issueToken($user, 'Expiring Device');

        // Force token into the past
        PersonalAccessToken::whereKey($issued->accessToken->id)->update([
            'expires_at' => now()->subMinutes(5),
            'created_at' => now()->subHours(48),
        ]);

        // Ensure Sanctum auth guard rejects expired token
        app('auth')->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $issued->plainTextToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_logout_revokes_current_sanctum_bearer_token(): void
    {
        $user = $this->createUser('customer');
        $service = app(TokenLifecycleService::class);
        $issued = $service->issueToken($user, 'Session A');
        $other = $service->issueToken($user, 'Session B');

        $this->withHeader('Authorization', 'Bearer ' . $issued->plainTextToken)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $issued->accessToken->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $other->accessToken->id]);

        app('auth')->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $issued->plainTextToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_password_change_revokes_other_tokens_and_password_reset_revokes_all_tokens(): void
    {
        $user = $this->createUser('customer', 'OldPass123!');
        $service = app(TokenLifecycleService::class);
        $tokenA = $service->issueToken($user, 'Current Phone');
        $tokenB = $service->issueToken($user, 'Old Laptop');

        // Changing password via Bearer token A keeps token A and revokes token B
        $this->withHeader('Authorization', 'Bearer ' . $tokenA->plainTextToken)
            ->putJson('/api/v1/customer/password', [
                'current_password' => 'OldPass123!',
                'password' => 'NewPass456!',
                'password_confirmation' => 'NewPass456!',
            ])
            ->assertOk();

        $this->assertDatabaseHas('personal_access_tokens', ['id' => $tokenA->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenB->accessToken->id]);

        // Password reset revokes ALL tokens including token A
        $user->verification_code = '654321';
        $user->save();

        app('auth')->forgetGuards();
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'code' => '654321',
            'password' => 'ResetPass789!',
            'password_confirmation' => 'ResetPass789!',
        ])->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenA->accessToken->id]);
    }

    public function test_banning_user_immediately_revokes_all_active_sanctum_tokens(): void
    {
        $customer = $this->createUser('customer');
        $service = app(TokenLifecycleService::class);
        $token1 = $service->issueToken($customer, 'Device 1');
        $token2 = $service->issueToken($customer, 'Device 2');

        // Admin bans the customer via Admin V1 endpoint
        $this->actingAs($this->admin(), 'sanctum')
            ->postJson("/api/v1/admin/customers/{$customer->id}/toggle-ban")
            ->assertOk()
            ->assertJsonPath('data.banned', true);

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token1->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token2->accessToken->id]);

        // Old token is immediately rejected
        app('auth')->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $token1->plainTextToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_user_cannot_list_or_revoke_another_users_tokens(): void
    {
        $userA = $this->createUser('customer', 'PassA123!');
        $userB = $this->createUser('customer', 'PassB123!');
        $service = app(TokenLifecycleService::class);

        $tokenA = $service->issueToken($userA, 'User A Phone');
        $tokenB = $service->issueToken($userB, 'User B Phone');

        // User A lists tokens — sees only their own token, never User B's
        $list = $this->withHeader('Authorization', 'Bearer ' . $tokenA->plainTextToken)
            ->getJson('/api/v1/auth/tokens')
            ->assertOk();
        $ids = collect($list->json('data.tokens'))->pluck('id')->all();
        $this->assertContains($tokenA->accessToken->id, $ids);
        $this->assertNotContains($tokenB->accessToken->id, $ids);

        // User A cannot revoke User B's token ID
        $this->withHeader('Authorization', 'Bearer ' . $tokenA->plainTextToken)
            ->deleteJson("/api/v1/auth/tokens/{$tokenB->accessToken->id}")
            ->assertStatus(404);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $tokenB->accessToken->id]);

        // User A CAN create a token with valid password and revoke their own token
        $created = $this->withHeader('Authorization', 'Bearer ' . $tokenA->plainTextToken)
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'CLI Client',
                'current_password' => 'PassA123!',
            ])
            ->assertStatus(201);
        $createdId = (int) $created->json('data.id');
        $this->assertNotEmpty($created->json('data.token'));
        $this->assertNotEmpty($created->json('data.expires_at'));

        $this->withHeader('Authorization', 'Bearer ' . $tokenA->plainTextToken)
            ->deleteJson("/api/v1/auth/tokens/{$createdId}")
            ->assertOk();
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $createdId]);
    }

    public function test_login_endpoint_enforces_rate_limiting_with_429(): void
    {
        $email = 'ratelimit_' . Str::lower(Str::random(8)) . '@example.test';
        $key = 'api_v1_login:' . sha1(strtolower($email) . '|127.0.0.1');
        RateLimiter::clear($key);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $email,
                'password' => 'WrongPassword!',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => 'WrongPassword!',
        ])->assertStatus(429);

        RateLimiter::clear($key);
    }

    public function test_mobile_v2_auth_issues_finite_expiry_token_and_rejects_expired_or_banned_tokens(): void
    {
        if (!config('legacy.enable_v2_mobile_api', true)) {
            $this->markTestSkipped('V2 mobile API disabled by config.');
        }

        $headers = ['System-Key' => (string) config('app.system_key')];
        $customer = $this->createUser('customer', 'Mobile123!');
        $service = app(TokenLifecycleService::class);
        $issued = $service->issueToken($customer, 'Mobile Device');

        // Valid token works on V2 /api/v2/auth/info and returns non-null ISO expires_at
        $infoResp = $this->withHeaders($headers)->postJson('/api/v2/auth/info', [
            'access_token' => $issued->plainTextToken,
        ])->assertOk();
        $this->assertTrue((bool) $infoResp->json('result'));
        $this->assertNotNull($infoResp->json('expires_at'));
        $this->assertSame($customer->id, (int) $infoResp->json('user.id'));

        // V2 logout revokes current Sanctum token cleanly
        $logoutToken = $service->issueToken($customer, 'Mobile Logout');
        $this->withHeaders(array_merge($headers, ['Authorization' => 'Bearer ' . $logoutToken->plainTextToken]))
            ->getJson('/api/v2/auth/logout')
            ->assertOk()
            ->assertJsonPath('result', true);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $logoutToken->accessToken->id]);

        // Expired token is rejected on V2 /api/v2/auth/info and deleted
        PersonalAccessToken::whereKey($issued->accessToken->id)->update([
            'expires_at' => now()->subMinute(),
        ]);
        $expiredResp = $this->withHeaders($headers)->postJson('/api/v2/auth/info', [
            'access_token' => $issued->plainTextToken,
        ])->assertOk();
        $this->assertFalse((bool) $expiredResp->json('result'));
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $issued->accessToken->id]);

        // Banned user token is rejected on V2 /api/v2/auth/info
        $freshToken = $service->issueToken($customer, 'Mobile Device 2');
        $customer->banned = 1;
        $customer->save();

        $bannedResp = $this->withHeaders($headers)->postJson('/api/v2/auth/info', [
            'access_token' => $freshToken->plainTextToken,
        ])->assertOk();
        $this->assertFalse((bool) $bannedResp->json('result'));
    }

    // ------------------------------------------------------------------
    // Post-Audit Remediation Regression Tests (HIGH-1, MEDIUM-1, MEDIUM-2)
    // ------------------------------------------------------------------

    private function mockGoogleSocialiteUsers(array $usersByAccessToken): void
    {
        $provider = Mockery::mock();
        $provider->shouldReceive('scopes')->with(['profile', 'email'])->andReturnSelf();
        $provider->shouldReceive('userFromToken')->andReturnUsing(
            function (string $token) use ($usersByAccessToken) {
                return $usersByAccessToken[$token] ?? null;
            }
        );

        Socialite::shouldReceive('driver')->with('google')->andReturn($provider);
    }

    private function makeSocialUserObject(string $id, string $email, string $name, string $token, array $rawUser = []): object
    {
        $obj = new \stdClass();
        $obj->id = $id;
        $obj->email = $email;
        $obj->name = $name;
        $obj->token = $token;
        $obj->user = $rawUser;
        return $obj;
    }

    public function test_v2_social_login_rejects_admin_staff_and_banned_accounts_without_mutating_data_or_issuing_tokens(): void
    {
        if (!config('legacy.enable_v2_mobile_api', true)) {
            $this->markTestSkipped('V2 mobile API disabled by config.');
        }

        $headers = ['System-Key' => (string) config('app.system_key')];

        // Accounts with existing provider_id (tests provider_id lookup branch)
        $adminByPid = $this->createUser('admin');
        $adminByPid->provider_id = 'google-admin-pid-1';
        $adminByPid->access_token = 'original-admin-tok';
        $adminByPid->save();

        $staffByPid = $this->createUser('staff');
        $staffByPid->provider_id = 'google-staff-pid-1';
        $staffByPid->access_token = 'original-staff-tok';
        $staffByPid->save();

        $bannedByPid = $this->createUser('customer');
        $bannedByPid->banned = 1;
        $bannedByPid->provider_id = 'google-banned-pid-1';
        $bannedByPid->access_token = 'original-banned-tok';
        $bannedByPid->save();

        // Accounts without provider_id (tests case-insensitive email lookup branch)
        $adminByEmail = $this->createUser('admin');
        $staffByEmail = $this->createUser('staff');
        $bannedByEmail = $this->createUser('customer');
        $bannedByEmail->banned = 1;
        $bannedByEmail->save();

        // Legitimate existing customer & brand-new social user
        $legitCustomer = $this->createUser('customer');
        $newEmail = 'new_social_' . Str::lower(Str::random(10)) . '@example.test';

        $this->mockGoogleSocialiteUsers([
            'tok-admin-pid' => $this->makeSocialUserObject('google-admin-pid-1', $adminByPid->email, 'Admin PID', 'mutated-admin-tok', ['email_verified' => true]),
            'tok-staff-pid' => $this->makeSocialUserObject('google-staff-pid-1', $staffByPid->email, 'Staff PID', 'mutated-staff-tok', ['email_verified' => true]),
            'tok-banned-pid' => $this->makeSocialUserObject('google-banned-pid-1', $bannedByPid->email, 'Banned PID', 'mutated-banned-tok', ['email_verified' => true]),
            'tok-admin-email' => $this->makeSocialUserObject('google-admin-email-new', strtoupper($adminByEmail->email), 'Admin Email', 'mutated-admin-e', ['email_verified' => true]),
            'tok-staff-email' => $this->makeSocialUserObject('google-staff-email-new', strtoupper($staffByEmail->email), 'Staff Email', 'mutated-staff-e', ['email_verified' => true]),
            'tok-banned-email' => $this->makeSocialUserObject('google-banned-email-new', strtoupper($bannedByEmail->email), 'Banned Email', 'mutated-banned-e', ['email_verified' => true]),
            'tok-legit-cust' => $this->makeSocialUserObject('google-legit-cust-1', $legitCustomer->email, 'Legit Customer', 'legit-oauth-tok', ['email_verified' => true]),
            'tok-brand-new' => $this->makeSocialUserObject('google-brand-new-1', $newEmail, 'Brand New Social', 'new-oauth-tok', ['email_verified' => true]),
        ]);

        // 1. All disallowed accounts (admin/staff/banned across both branches) return 403, mint 0 tokens, and mutate nothing
        $rejectedCases = [
            [$adminByPid, 'google-admin-pid-1', 'tok-admin-pid', 'google-admin-pid-1', 'original-admin-tok'],
            [$staffByPid, 'google-staff-pid-1', 'tok-staff-pid', 'google-staff-pid-1', 'original-staff-tok'],
            [$bannedByPid, 'google-banned-pid-1', 'tok-banned-pid', 'google-banned-pid-1', 'original-banned-tok'],
            [$adminByEmail, 'google-admin-email-new', 'tok-admin-email', null, null],
            [$staffByEmail, 'google-staff-email-new', 'tok-staff-email', null, null],
            [$bannedByEmail, 'google-banned-email-new', 'tok-banned-email', null, null],
        ];

        foreach ($rejectedCases as [$account, $providerParam, $accessToken, $expectedPid, $expectedTok]) {
            $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
                'social_provider' => 'google',
                'provider' => $providerParam,
                'access_token' => $accessToken,
            ])->assertStatus(403)
                ->assertJsonPath('result', false)
                ->assertJsonPath('user', null);

            $fresh = $account->fresh();
            $this->assertSame(0, $fresh->tokens()->count());
            $this->assertSame($expectedPid, $fresh->provider_id);
            $this->assertSame($expectedTok, $fresh->access_token);
        }

        // 2. Existing unbanned customer still logs in cleanly with finite-expiry token
        $legitResp = $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
            'social_provider' => 'google',
            'provider' => 'google-legit-cust-1',
            'access_token' => 'tok-legit-cust',
        ])->assertOk()
            ->assertJsonPath('result', true)
            ->assertJsonPath('user.id', $legitCustomer->id);
        $this->assertNotEmpty($legitResp->json('access_token'));
        $this->assertNotEmpty($legitResp->json('expires_at'));
        $this->assertSame('google-legit-cust-1', $legitCustomer->fresh()->provider_id);

        // 3. Brand-new social user is explicitly created as user_type = customer with finite-expiry token
        $newResp = $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
            'social_provider' => 'google',
            'provider' => 'google-brand-new-1',
            'access_token' => 'tok-brand-new',
        ])->assertOk()
            ->assertJsonPath('result', true);
        $createdUser = User::where('email', $newEmail)->firstOrFail();
        $this->assertSame('customer', $createdUser->user_type);
        $this->assertNotEmpty($newResp->json('expires_at'));
        $this->assertSame(1, $createdUser->tokens()->count());
    }

    public function test_stop_impersonation_rejects_banned_admin_and_staff_and_regenerates_session_for_eligible_admin(): void
    {
        $spaHeaders = ['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/customer/dashboard'];
        $service = app(TokenLifecycleService::class);
        $customer = $this->createUser('customer');

        // 1. Banned admin cannot restore session via stop-impersonation -> 403 + tokens revoked + session invalidated
        $bannedAdmin = $this->createUser('admin');
        $bannedAdminToken = $service->issueToken($bannedAdmin, 'Banned Admin Token');
        $bannedAdmin->banned = 1;
        $bannedAdmin->save();

        $this->withHeaders($spaHeaders)
            ->actingAs($customer, 'web')
            ->withSession([
                'impersonator_admin_id' => $bannedAdmin->id,
                'impersonator_admin_name' => $bannedAdmin->name,
                'impersonator_return_url' => '/admin/customers',
            ])
            ->postJson('/api/v1/auth/stop-impersonation')
            ->assertStatus(403);

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $bannedAdminToken->accessToken->id]);
        $this->assertGuest('web');

        // 2. Banned staff also rejected with 403
        $bannedStaff = $this->createUser('staff');
        $bannedStaff->banned = 1;
        $bannedStaff->save();

        $this->withHeaders($spaHeaders)
            ->actingAs($customer, 'web')
            ->withSession([
                'impersonator_admin_id' => $bannedStaff->id,
                'impersonator_admin_name' => $bannedStaff->name,
                'impersonator_return_url' => '/admin/customers',
            ])
            ->postJson('/api/v1/auth/stop-impersonation')
            ->assertStatus(403);
        $this->assertGuest('web');

        // 3. Eligible unbanned admin succeeds and regenerates session ID
        $activeAdmin = $this->createUser('admin');
        $this->withHeaders($spaHeaders)
            ->actingAs($customer, 'web')
            ->withSession([
                'impersonator_admin_id' => $activeAdmin->id,
                'impersonator_admin_name' => $activeAdmin->name,
                'impersonator_return_url' => '/admin/customers',
            ]);
        $preSessionId = session()->getId();

        $this->withHeaders($spaHeaders)
            ->postJson('/api/v1/auth/stop-impersonation')
            ->assertOk()
            ->assertJsonPath('data.user.id', $activeAdmin->id);

        $this->assertNotSame($preSessionId, session()->getId());
        $this->assertAuthenticatedAs($activeAdmin, 'web');
    }

    public function test_token_creation_requires_totp_step_up_for_2fa_enabled_admin_and_staff_and_blocks_banned_cookie_sessions(): void
    {
        $twoFactor = app(TwoFactorAuthService::class);
        $tokenService = app(TokenLifecycleService::class);
        $spaHeaders = ['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/admin/security'];

        // Enable confirmed 2FA for an admin and a staff account
        $admin = $this->createUser('admin', 'AdminPass123!');
        $adminSecret = $twoFactor->generateSecret();
        $admin->two_factor_secret = $twoFactor->encryptSecret($adminSecret);
        $admin->two_factor_confirmed_at = now();
        $admin->save();
        $twoFactor->clearFailedVerifications("token-create:{$admin->id}|127.0.0.1");

        $staff = $this->createUser('staff', 'StaffPass123!');
        $staffSecret = $twoFactor->generateSecret();
        $staff->two_factor_secret = $twoFactor->encryptSecret($staffSecret);
        $staff->two_factor_confirmed_at = now();
        $staff->save();
        $twoFactor->clearFailedVerifications("token-create:{$staff->id}|127.0.0.1");

        // 1. 2FA-enabled admin with password only -> 422, zero tokens created
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'No TOTP Admin',
                'current_password' => 'AdminPass123!',
            ])
            ->assertStatus(422);
        $this->assertSame(0, $admin->tokens()->count());

        // 2. 2FA-enabled staff with password only -> 422, zero tokens created
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'No TOTP Staff',
                'current_password' => 'StaffPass123!',
            ])
            ->assertStatus(422);
        $this->assertSame(0, $staff->tokens()->count());

        // 3. Invalid TOTP code -> 422, zero tokens created
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'Bad TOTP Admin',
                'current_password' => 'AdminPass123!',
                'code' => '000000',
            ])
            ->assertStatus(422);
        $this->assertSame(0, $admin->tokens()->count());

        // 4. Valid password + valid TOTP code -> 201, finite-expiry token created
        $validCode = $twoFactor->currentCode($adminSecret);
        $created = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'ERP Sync',
                'current_password' => 'AdminPass123!',
                'code' => $validCode,
            ])
            ->assertStatus(201);
        $this->assertNotEmpty($created->json('data.token'));
        $this->assertNotEmpty($created->json('data.expires_at'));
        $this->assertSame(1, $admin->tokens()->count());

        // 5. Replaying the exact same TOTP code within the same 30s window -> 422
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'Replay Attempt',
                'current_password' => 'AdminPass123!',
                'code' => $validCode,
            ])
            ->assertStatus(422);
        $this->assertSame(1, $admin->tokens()->count());

        // 6. Non-2FA admin keeps password-only token creation
        $plainAdmin = $this->createUser('admin', 'PlainPass123!');
        $this->actingAs($plainAdmin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'Non-2FA Token',
                'current_password' => 'PlainPass123!',
            ])
            ->assertStatus(201);

        // 7. Banned cookie-authenticated session is blocked (403) on GET/POST/DELETE /api/v1/auth/tokens*
        $bannedUser = $this->createUser('customer', 'BannedPass123!');
        $existingTok = $tokenService->issueToken($bannedUser, 'Before Ban');
        User::whereKey($bannedUser->id)->update(['banned' => 1]);
        $bannedUser->refresh();

        foreach ([
            ['GET', '/api/v1/auth/tokens', []],
            ['POST', '/api/v1/auth/tokens', ['name' => 'Blocked', 'current_password' => 'BannedPass123!']],
            ['DELETE', '/api/v1/auth/tokens', []],
            ['DELETE', '/api/v1/auth/tokens/' . $existingTok->accessToken->id, []],
        ] as [$method, $uri, $payload]) {
            app('auth')->forgetGuards();
            $this->withHeaders($spaHeaders)
                ->actingAs($bannedUser, 'web')
                ->json($method, $uri, $payload)
                ->assertStatus(403);
            $this->assertGuest('web');
        }

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $existingTok->accessToken->id]);
    }

    public function test_v2_social_login_requires_provider_verified_email_for_existing_accounts_and_rejects_empty_provider_id(): void
    {
        if (!config('legacy.enable_v2_mobile_api', true)) {
            $this->markTestSkipped('V2 mobile API disabled by config.');
        }

        $headers = ['System-Key' => (string) config('app.system_key')];

        $customerUnverified = $this->createUser('customer');
        $sellerUnverified = $this->createUser('seller');
        $customerVerified = $this->createUser('customer');
        $sellerVerified = $this->createUser('seller');

        $alreadyLinkedCustomer = $this->createUser('customer');
        $alreadyLinkedCustomer->provider_id = 'existing-linked-pid-999';
        $alreadyLinkedCustomer->access_token = 'untouched-linked-tok';
        $alreadyLinkedCustomer->save();

        $this->mockGoogleSocialiteUsers([
            'tok-cust-missing' => $this->makeSocialUserObject('pid-cust-1', $customerUnverified->email, 'Cust', 'mut-1', []),
            'tok-cust-false' => $this->makeSocialUserObject('pid-cust-2', $customerUnverified->email, 'Cust', 'mut-2', ['email_verified' => false]),
            'tok-cust-string' => $this->makeSocialUserObject('pid-cust-3', $customerUnverified->email, 'Cust', 'mut-3', ['email_verified' => 'yes']),
            'tok-seller-missing' => $this->makeSocialUserObject('pid-sell-1', $sellerUnverified->email, 'Seller', 'mut-4', []),
            'tok-seller-false' => $this->makeSocialUserObject('pid-sell-2', $sellerUnverified->email, 'Seller', 'mut-5', ['verified_email' => false]),
            'tok-cust-verified' => $this->makeSocialUserObject('pid-cust-ok', $customerVerified->email, 'Cust OK', 'ok-cust-tok', ['verified_email' => true]),
            'tok-seller-verified' => $this->makeSocialUserObject('pid-sell-ok', $sellerVerified->email, 'Seller OK', 'ok-sell-tok', ['email_verified' => true]),
            'tok-empty-id' => $this->makeSocialUserObject('', 'nobody_' . Str::random(6) . '@example.test', 'Spoof', 'spoof-tok', ['email_verified' => true]),
        ]);

        // 1. Missing, false, or untrusted provider verification claims fail with 403 for both customers & sellers,
        //    even if the client attempts to spoof email_verified=true in the request body.
        foreach ([
            [$customerUnverified, 'pid-cust-1', 'tok-cust-missing'],
            [$customerUnverified, 'pid-cust-2', 'tok-cust-false'],
            [$customerUnverified, 'pid-cust-3', 'tok-cust-string'],
            [$sellerUnverified, 'pid-sell-1', 'tok-seller-missing'],
            [$sellerUnverified, 'pid-sell-2', 'tok-seller-false'],
        ] as [$target, $providerParam, $tok]) {
            $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
                'social_provider' => 'google',
                'provider' => $providerParam,
                'access_token' => $tok,
                'email_verified' => true,
            ])->assertStatus(403)
                ->assertJsonPath('result', false)
                ->assertJsonPath('user', null);

            $fresh = $target->fresh();
            $this->assertNull($fresh->provider_id);
            $this->assertNull($fresh->access_token);
            $this->assertSame(0, $fresh->tokens()->count());
        }

        // 2. Empty provider ID from Socialite MUST NOT fall back to client-supplied $request->provider -> 401
        $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
            'social_provider' => 'google',
            'provider' => 'existing-linked-pid-999',
            'access_token' => 'tok-empty-id',
        ])->assertStatus(401)
            ->assertJsonPath('result', false)
            ->assertJsonPath('user', null);

        $this->assertSame('untouched-linked-tok', $alreadyLinkedCustomer->fresh()->access_token);
        $this->assertSame(0, $alreadyLinkedCustomer->fresh()->tokens()->count());

        // 3. Provider-verified customer & seller email linking succeeds cleanly with finite-expiry tokens
        $custOk = $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
            'social_provider' => 'google',
            'provider' => 'pid-cust-ok',
            'access_token' => 'tok-cust-verified',
        ])->assertOk()
            ->assertJsonPath('result', true)
            ->assertJsonPath('user.id', $customerVerified->id);
        $this->assertNotEmpty($custOk->json('expires_at'));
        $this->assertSame('pid-cust-ok', $customerVerified->fresh()->provider_id);

        $sellerOk = $this->withHeaders($headers)->postJson('/api/v2/auth/social-login', [
            'social_provider' => 'google',
            'provider' => 'pid-sell-ok',
            'access_token' => 'tok-seller-verified',
        ])->assertOk()
            ->assertJsonPath('result', true)
            ->assertJsonPath('user.id', $sellerVerified->id);
        $this->assertNotEmpty($sellerOk->json('expires_at'));
        $this->assertSame('pid-sell-ok', $sellerVerified->fresh()->provider_id);
    }

    public function test_stateless_bearer_stop_impersonation_returns_403_instead_of_500(): void
    {
        $customer = $this->createUser('customer');
        $issued = app(TokenLifecycleService::class)->issueToken($customer, 'Stateless Mobile Client');

        $this->withHeader('Authorization', 'Bearer ' . $issued->plainTextToken)
            ->postJson('/api/v1/auth/stop-impersonation')
            ->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    public function test_token_creation_locks_out_2fa_enabled_account_on_fifth_failed_attempt(): void
    {
        $twoFactor = app(TwoFactorAuthService::class);
        $admin = $this->createUser('admin', 'AdminPass123!');
        $secret = $twoFactor->generateSecret();
        $admin->two_factor_secret = $twoFactor->encryptSecret($secret);
        $admin->two_factor_confirmed_at = now();
        $admin->save();

        $scope = "token-create:{$admin->id}|127.0.0.1";
        $twoFactor->clearFailedVerifications($scope);

        for ($i = 0; $i < 4; $i++) {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/auth/tokens', [
                    'name' => 'Bad Attempt',
                    'current_password' => 'AdminPass123!',
                    'code' => '000000',
                ])
                ->assertStatus(422);
        }

        // 5th failed attempt immediately returns 429 lockout
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'Fifth Attempt',
                'current_password' => 'AdminPass123!',
                'code' => '000000',
            ])
            ->assertStatus(429);

        // Even a valid TOTP is blocked while locked out
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/tokens', [
                'name' => 'Blocked Valid',
                'current_password' => 'AdminPass123!',
                'code' => $twoFactor->currentCode($secret),
            ])
            ->assertStatus(429);

        $this->assertSame(0, $admin->tokens()->count());
        $twoFactor->clearFailedVerifications($scope);
    }
}
