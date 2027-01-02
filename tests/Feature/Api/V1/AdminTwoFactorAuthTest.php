<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use App\Services\TokenLifecycleService;
use App\Services\TwoFactorAuthService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AdminTwoFactorAuthTest extends TestCase
{
    use DatabaseTransactions;

    private function createUser(string $userType = 'staff', string $password = 'Secret123!'): User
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

    private function createStaffWithPerm(string $perm = 'view_dashboard', string $password = 'Secret123!'): User
    {
        $staff = $this->createUser('staff', $password);
        $role = Role::create(['name' => 'TfaRole_' . Str::random(6), 'guard_name' => 'web']);
        $role->syncPermissions([Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web'])]);
        $staff->assignRole($role);

        return $staff->fresh();
    }

    private function clearTwoFactorLimitersFor(User $user, ?string $challengeToken = null): void
    {
        $svc = app(TwoFactorAuthService::class);
        foreach (['setup', 'confirm', 'regen', 'disable', 'challenge-user', 'token-create'] as $prefix) {
            $svc->clearFailedVerifications("{$prefix}:{$user->id}|127.0.0.1");
        }
        if ($challengeToken) {
            $svc->clearFailedVerifications('challenge:' . hash('sha256', $challengeToken) . '|127.0.0.1');
        }
        RateLimiter::clear('2fa-ip:127.0.0.1');
        RateLimiter::clear('2fa:' . sha1($user->id . '|127.0.0.1'));
        RateLimiter::clear(md5('two-factor-verify' . '2fa-ip:127.0.0.1'));
        RateLimiter::clear(md5('two-factor-verify' . '2fa:' . sha1($user->id . '|127.0.0.1')));
    }

    // ------------------------------------------------------------------
    // 1. Enrollment, Encrypted Storage, Invalid Code Rejection & One-Time Recovery Codes
    // ------------------------------------------------------------------

    public function test_admin_can_enroll_2fa_secret_is_encrypted_at_rest_and_invalid_code_is_rejected(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $svc = app(TwoFactorAuthService::class);
        $this->clearTwoFactorLimitersFor($admin);

        // Initial status: disabled, no secrets exposed
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/auth/two-factor/status')
            ->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.pending_setup', false)
            ->assertJsonMissing(['secret', 'two_factor_secret', 'recovery_codes']);

        // Wrong current password rejected
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'Wrong!'])
            ->assertStatus(422);

        // Valid setup returns Base32 secret + otpauth URI + SVG QR; stores ENCRYPTED secret at rest
        $setup = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'AdminPass123!'])
            ->assertOk();

        $rawSecret = (string) $setup->json('data.secret');
        $this->assertMatchesRegularExpression('/^[A-Z2-7]{32}$/', $rawSecret);
        $this->assertStringStartsWith('otpauth://totp/', (string) $setup->json('data.otpauth_uri'));
        $this->assertStringContainsString('<svg', (string) $setup->json('data.qr_svg'));

        $admin->refresh();
        $this->assertNotSame($rawSecret, (string) $admin->two_factor_secret);
        $this->assertSame($rawSecret, Crypt::decryptString((string) $admin->two_factor_secret));
        $this->assertNull($admin->two_factor_confirmed_at);

        // User serialization NEVER leaks two_factor_secret or two_factor_recovery_codes
        $serialized = $admin->toArray();
        $this->assertArrayNotHasKey('two_factor_secret', $serialized);
        $this->assertArrayNotHasKey('two_factor_recovery_codes', $serialized);

        // Invalid TOTP code does NOT enable 2FA
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/confirm', ['code' => '000000'])
            ->assertStatus(422);
        $this->assertFalse($admin->fresh()->hasTwoFactorEnabled());

        // Valid TOTP code enables 2FA and returns 8 recovery codes once
        $validCode = $svc->currentCode($rawSecret);
        $confirm = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/confirm', ['code' => $validCode])
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.recovery_codes_remaining', 8);

        $recoveryCodes = (array) $confirm->json('data.recovery_codes');
        $this->assertCount(8, $recoveryCodes);
        $admin->refresh();
        $this->assertTrue($admin->hasTwoFactorEnabled());

        // Stored recovery codes are encrypted + hashed (raw plaintext never appears in DB)
        foreach ($recoveryCodes as $plain) {
            $this->assertStringNotContainsString($plain, (string) $admin->two_factor_recovery_codes);
            $this->assertStringNotContainsString(str_replace('-', '', $plain), (string) $admin->two_factor_recovery_codes);
        }

        // Subsequent status NEVER returns recovery codes or secret again
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/auth/two-factor/status')
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.recovery_codes_remaining', 8)
            ->assertJsonMissing(['secret', 'recovery_codes']);
    }

    // ------------------------------------------------------------------
    // 2. Login Enforcement, Incomplete Session Protection, TOTP Replay Prevention & RBAC Parity
    // ------------------------------------------------------------------

    public function test_login_with_2fa_requires_challenge_prevents_incomplete_access_and_blocks_totp_replay(): void
    {
        $staff = $this->createStaffWithPerm('view_dashboard', 'StaffPass123!');
        $svc = app(TwoFactorAuthService::class);
        $this->clearTwoFactorLimitersFor($staff);

        // Enroll and confirm 2FA directly via service for clean time-slice control
        $secret = $svc->generateSecret();
        $recovery = $svc->generateRecoveryCodes();
        $staff->two_factor_secret = $svc->encryptSecret($secret);
        $staff->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $staff->two_factor_confirmed_at = now();
        $staff->save();

        // Step 1: Password login (stateful SPA origin) returns requires_two_factor = true and does NOT authenticate session
        $spaHeaders = ['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/login'];
        $login = $this->withHeaders($spaHeaders)->postJson('/api/v1/auth/login', [
            'email' => $staff->email,
            'password' => 'StaffPass123!',
            'portal' => 'admin',
        ])->assertOk()
            ->assertJsonPath('data.requires_two_factor', true)
            ->assertJsonPath('data.user', null);

        $challengeToken = (string) $login->json('data.challenge_token');
        $this->assertNotEmpty($challengeToken);
        $preSessionId = session()->getId();

        // Incomplete login session CANNOT access protected Admin endpoints
        $this->withHeaders($spaHeaders)->getJson('/api/v1/admin/dashboard')->assertStatus(401);
        $this->withHeaders($spaHeaders)->getJson('/api/v1/auth/me')->assertStatus(401);

        // Wrong TOTP code fails (422) and still does not grant access
        $this->withHeaders($spaHeaders)->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $challengeToken,
            'code' => '999999',
        ])->assertStatus(422);
        $this->withHeaders($spaHeaders)->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        // Valid TOTP code completes login, regenerates session ID (anti-fixation), and preserves existing Staff RBAC
        $code = $svc->currentCode($secret);
        $this->withHeaders($spaHeaders)->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $challengeToken,
            'code' => $code,
        ])->assertOk()
            ->assertJsonPath('data.requires_two_factor', false)
            ->assertJsonPath('data.user.id', $staff->id)
            ->assertJsonPath('data.user.two_factor_enabled', true);

        $this->assertNotSame($preSessionId, session()->getId());

        // Now authorized Admin V1 route succeeds, unauthorized Admin V1 route still returns 403 (RBAC intact!)
        $this->getJson('/api/v1/admin/dashboard')->assertOk();
        $this->getJson('/api/v1/admin/orders')->assertStatus(403);

        // Reusing the same challenge token fails (single-use)
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $challengeToken,
            'code' => $code,
        ])->assertStatus(422);

        // Replay of the exact same TOTP code on a brand-new login challenge within the same 30s window is REJECTED
        $this->postJson('/api/v1/auth/logout')->assertOk();
        $login2 = $this->postJson('/api/v1/auth/login', [
            'email' => $staff->email,
            'password' => 'StaffPass123!',
            'portal' => 'admin',
        ])->assertOk();
        $challenge2 = (string) $login2->json('data.challenge_token');

        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $challenge2,
            'code' => $code,
        ])->assertStatus(422);
    }

    // ------------------------------------------------------------------
    // 3. Recovery Code Single-Use & Regeneration
    // ------------------------------------------------------------------

    public function test_recovery_code_is_single_use_and_regeneration_invalidates_previous_codes(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $svc = app(TwoFactorAuthService::class);
        $this->clearTwoFactorLimitersFor($admin);

        $secret = $svc->generateSecret();
        $recovery = $svc->generateRecoveryCodes();
        $admin->two_factor_secret = $svc->encryptSecret($secret);
        $admin->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $admin->two_factor_confirmed_at = now();
        $admin->save();

        $firstCode = $recovery['plain'][0];
        $secondCode = $recovery['plain'][1];

        // Login with first recovery code succeeds and decrements remaining count to 7
        $login1 = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'AdminPass123!',
            'portal' => 'admin',
        ])->assertOk();
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $login1->json('data.challenge_token'),
            'recovery_code' => $firstCode,
        ])->assertOk()
            ->assertJsonPath('data.used_recovery_code', true)
            ->assertJsonPath('data.recovery_codes_remaining', 7);

        // Logout and attempt reusing the exact same first recovery code -> REJECTED (422)
        $this->postJson('/api/v1/auth/logout')->assertOk();
        $login2 = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'AdminPass123!',
            'portal' => 'admin',
        ])->assertOk();
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $login2->json('data.challenge_token'),
            'recovery_code' => $firstCode,
        ])->assertStatus(422);

        // Regenerate recovery codes (requires current_password + valid TOTP code)
        $totp = $svc->currentCode($secret);
        $regen = $this->actingAs($admin->fresh(), 'sanctum')
            ->postJson('/api/v1/auth/two-factor/recovery-codes', [
                'current_password' => 'AdminPass123!',
                'code' => $totp,
            ])
            ->assertOk()
            ->assertJsonPath('data.recovery_codes_remaining', 8);

        $newCodes = (array) $regen->json('data.recovery_codes');
        $this->assertCount(8, $newCodes);

        // Old unused secondCode is now INVALIDATED
        app('auth')->forgetGuards();
        $login3 = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'AdminPass123!',
            'portal' => 'admin',
        ])->assertOk();
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $login3->json('data.challenge_token'),
            'recovery_code' => $secondCode,
        ])->assertStatus(422);

        // New recovery code works
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $login3->json('data.challenge_token'),
            'recovery_code' => $newCodes[0],
        ])->assertOk()
            ->assertJsonPath('data.recovery_codes_remaining', 7);
    }

    // ------------------------------------------------------------------
    // 4. Rate Limiting, Lockout, Banned User Restrictions & Unauthorized Management
    // ------------------------------------------------------------------

    public function test_2fa_challenge_locks_out_after_repeated_failures_and_blocks_banned_users(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $svc = app(TwoFactorAuthService::class);
        $this->clearTwoFactorLimitersFor($admin);

        $secret = $svc->generateSecret();
        $recovery = $svc->generateRecoveryCodes();
        $admin->two_factor_secret = $svc->encryptSecret($secret);
        $admin->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $admin->two_factor_confirmed_at = now();
        $admin->save();

        // 5 consecutive invalid attempts lock out the challenge with 429
        $challenge = $svc->createLoginChallenge($admin, false, '127.0.0.1')['challenge_token'];
        $this->clearTwoFactorLimitersFor($admin, $challenge);

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/auth/two-factor/challenge', [
                'challenge_token' => $challenge,
                'code' => '111111',
            ])->assertStatus(422);
        }

        // 5th failed attempt triggers lockout (429) and invalidates the challenge
        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $challenge,
            'code' => '111111',
        ])->assertStatus(429);

        // Even with a fresh challenge, banned admin CANNOT complete 2FA
        $this->clearTwoFactorLimitersFor($admin, $challenge);
        $freshChallenge = $svc->createLoginChallenge($admin, false, '127.0.0.1')['challenge_token'];
        $admin->banned = 1;
        $admin->save();

        $this->postJson('/api/v1/auth/two-factor/challenge', [
            'challenge_token' => $freshChallenge,
            'code' => $svc->currentCode($secret),
        ])->assertStatus(403);
    }

    public function test_customers_sellers_and_unauthenticated_users_cannot_manage_admin_2fa(): void
    {
        $customer = $this->createUser('customer', 'CustPass123!');
        $seller = $this->createUser('seller', 'SellPass123!');

        // Unauthenticated rejected (401)
        $this->getJson('/api/v1/auth/two-factor/status')->assertStatus(401);
        $this->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'x'])->assertStatus(401);
        $this->postJson('/api/v1/auth/two-factor/disable', ['current_password' => 'x'])->assertStatus(401);

        // Customer & Seller rejected (403) on Admin/Staff 2FA endpoints
        foreach ([$customer, $seller] as $actor) {
            $this->actingAs($actor, 'sanctum')->getJson('/api/v1/auth/two-factor/status')->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'CustPass123!'])->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->postJson('/api/v1/auth/two-factor/disable', ['current_password' => 'CustPass123!'])->assertStatus(403);
        }

        // Customer and Seller logins remain completely unaffected
        $this->postJson('/api/v1/auth/login', [
            'email' => $customer->email,
            'password' => 'CustPass123!',
            'portal' => 'customer',
        ])->assertOk()
            ->assertJsonPath('data.requires_two_factor', false)
            ->assertJsonPath('data.user.id', $customer->id);
    }

    // ------------------------------------------------------------------
    // 5. Administrative CLI Recovery Command (php artisan admin:2fa-reset)
    // ------------------------------------------------------------------

    public function test_artisan_admin_2fa_reset_enforces_role_confirmation_and_clears_2fa_safely(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $customer = $this->createUser('customer', 'CustPass123!');
        $svc = app(TwoFactorAuthService::class);
        $tokenSvc = app(TokenLifecycleService::class);

        $secret = $svc->generateSecret();
        $recovery = $svc->generateRecoveryCodes();
        $admin->two_factor_secret = $svc->encryptSecret($secret);
        $admin->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $admin->two_factor_confirmed_at = now();
        $admin->save();

        $activeToken = $tokenSvc->issueToken($admin, 'Admin CLI Token');

        // 1. Missing account fails cleanly
        $this->artisan('admin:2fa-reset', ['email' => 'nonexistent_2fa@example.test'])
            ->assertExitCode(1);

        // 2. Non-admin/non-staff account (customer) is rejected
        $this->artisan('admin:2fa-reset', ['email' => $customer->email])
            ->expectsOutputToContain('restricted to admin and staff accounts')
            ->assertExitCode(1);

        // 3. Declining confirmation leaves 2FA intact and never prints secrets
        $this->artisan('admin:2fa-reset', ['email' => $admin->email])
            ->expectsConfirmation(
                "Are you sure you want to reset two-factor authentication and revoke API tokens for {$admin->email}?",
                'no'
            )
            ->doesntExpectOutputToContain($secret)
            ->assertExitCode(1);
        $this->assertTrue($admin->fresh()->hasTwoFactorEnabled());

        // 4. Confirming resets 2FA, revokes API tokens, never prints secret/recovery codes, and restores login
        $this->artisan('admin:2fa-reset', [
            'email' => $admin->email,
            '--reason' => 'Lost authenticator device',
        ])
            ->expectsConfirmation(
                "Are you sure you want to reset two-factor authentication and revoke API tokens for {$admin->email}?",
                'yes'
            )
            ->doesntExpectOutputToContain($secret)
            ->doesntExpectOutputToContain($recovery['plain'][0])
            ->assertExitCode(0);

        $admin->refresh();
        $this->assertFalse($admin->hasTwoFactorEnabled());
        $this->assertNull($admin->two_factor_secret);
        $this->assertNull($admin->two_factor_recovery_codes);
        $this->assertNull($admin->two_factor_confirmed_at);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $activeToken->accessToken->id]);

        // Admin can now sign in normally without 2FA lockout
        $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'AdminPass123!',
            'portal' => 'admin',
        ])->assertOk()
            ->assertJsonPath('data.requires_two_factor', false)
            ->assertJsonPath('data.user.id', $admin->id);
    }

    public function test_disable_2fa_requires_password_and_valid_code_and_revokes_other_tokens(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $svc = app(TwoFactorAuthService::class);
        $tokenSvc = app(TokenLifecycleService::class);
        $this->clearTwoFactorLimitersFor($admin);

        $secret = $svc->generateSecret();
        $recovery = $svc->generateRecoveryCodes();
        $admin->two_factor_secret = $svc->encryptSecret($secret);
        $admin->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $admin->two_factor_confirmed_at = now();
        $admin->save();

        $currentToken = $tokenSvc->issueToken($admin, 'Current Session');
        $otherToken = $tokenSvc->issueToken($admin, 'Other Device');

        // Missing TOTP/recovery code rejected (422)
        $this->withHeader('Authorization', 'Bearer ' . $currentToken->plainTextToken)
            ->postJson('/api/v1/auth/two-factor/disable', [
                'current_password' => 'AdminPass123!',
            ])
            ->assertStatus(422);
        $this->assertTrue($admin->fresh()->hasTwoFactorEnabled());

        // Wrong password rejected (422)
        $this->withHeader('Authorization', 'Bearer ' . $currentToken->plainTextToken)
            ->postJson('/api/v1/auth/two-factor/disable', [
                'current_password' => 'WrongPass!',
                'code' => $svc->currentCode($secret),
            ])
            ->assertStatus(422);
        $this->assertTrue($admin->fresh()->hasTwoFactorEnabled());

        // Valid password + TOTP code disables 2FA and revokes other tokens
        $this->withHeader('Authorization', 'Bearer ' . $currentToken->plainTextToken)
            ->postJson('/api/v1/auth/two-factor/disable', [
                'current_password' => 'AdminPass123!',
                'code' => $svc->currentCode($secret),
            ])
            ->assertOk()
            ->assertJsonPath('data.enabled', false);

        $admin->refresh();
        $this->assertFalse($admin->hasTwoFactorEnabled());
        $this->assertNull($admin->two_factor_secret);
        $this->assertNull($admin->two_factor_recovery_codes);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $currentToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $otherToken->accessToken->id]);
    }

    public function test_two_factor_setup_locks_out_after_repeated_wrong_passwords(): void
    {
        $admin = $this->createUser('admin', 'AdminPass123!');
        $svc = app(TwoFactorAuthService::class);
        $this->clearTwoFactorLimitersFor($admin);

        // First 4 wrong passwords return 422
        for ($i = 0; $i < 4; $i++) {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'WrongPassword!'])
                ->assertStatus(422);
        }

        // 5th wrong password triggers TwoFactorAuthService lockout (429)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'WrongPassword!'])
            ->assertStatus(429)
            ->assertJsonPath('message', 'Too many verification attempts. Please try again later.');

        // Even the correct password is rejected with 429 lockout countdown while locked out
        $lockedResp = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'AdminPass123!'])
            ->assertStatus(429);
        $this->assertStringContainsString('Please try again in', (string) $lockedResp->json('message'));

        // Once lockout & route throttle window clear, setup succeeds with valid password
        $this->clearTwoFactorLimitersFor($admin);
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/setup', ['current_password' => 'AdminPass123!'])
            ->assertOk()
            ->assertJsonPath('data.pending_setup', true);
    }

    public function test_two_factor_status_rejects_banned_users_and_endpoints_return_429_consistently_on_fifth_failure(): void
    {
        $svc = app(TwoFactorAuthService::class);

        // 1. Banned admin & banned staff are rejected with 403 on GET /api/v1/auth/two-factor/status
        foreach (['admin', 'staff'] as $roleType) {
            $banned = $this->createUser($roleType, 'Pass123!');
            $banned->banned = 1;
            $banned->save();

            $this->actingAs($banned, 'sanctum')
                ->getJson('/api/v1/auth/two-factor/status')
                ->assertStatus(403);
        }

        // 2. confirm() returns 422 on attempts 1-4 and 429 immediately on attempt 5
        $pendingAdmin = $this->createUser('admin', 'AdminPass123!');
        $pendingSecret = $svc->generateSecret();
        $pendingAdmin->two_factor_secret = $svc->encryptSecret($pendingSecret);
        $pendingAdmin->two_factor_confirmed_at = null;
        $pendingAdmin->save();
        $this->clearTwoFactorLimitersFor($pendingAdmin);

        for ($i = 0; $i < 4; $i++) {
            $this->actingAs($pendingAdmin, 'sanctum')
                ->postJson('/api/v1/auth/two-factor/confirm', ['code' => '000000'])
                ->assertStatus(422);
        }
        $this->actingAs($pendingAdmin, 'sanctum')
            ->postJson('/api/v1/auth/two-factor/confirm', ['code' => '000000'])
            ->assertStatus(429)
            ->assertJsonPath('message', 'Too many verification attempts. Please try again later.');
        $this->clearTwoFactorLimitersFor($pendingAdmin);

        // 3. regenerateRecoveryCodes() and disable() each return 429 immediately on attempt 5
        foreach ([
            ['/api/v1/auth/two-factor/recovery-codes', ['current_password' => 'WrongPass!', 'code' => '000000']],
            ['/api/v1/auth/two-factor/disable', ['current_password' => 'WrongPass!', 'code' => '000000']],
        ] as [$endpoint, $payload]) {
            $confirmedAdmin = $this->createUser('admin', 'AdminPass123!');
            $secret = $svc->generateSecret();
            $confirmedAdmin->two_factor_secret = $svc->encryptSecret($secret);
            $confirmedAdmin->two_factor_recovery_codes = $svc->generateRecoveryCodes()['encrypted_hashes'];
            $confirmedAdmin->two_factor_confirmed_at = now();
            $confirmedAdmin->save();
            $this->clearTwoFactorLimitersFor($confirmedAdmin);

            for ($i = 0; $i < 4; $i++) {
                $this->actingAs($confirmedAdmin, 'sanctum')
                    ->postJson($endpoint, $payload)
                    ->assertStatus(422);
            }

            $this->actingAs($confirmedAdmin, 'sanctum')
                ->postJson($endpoint, $payload)
                ->assertStatus(429)
                ->assertJsonPath('message', 'Too many verification attempts. Please try again later.');

            $this->clearTwoFactorLimitersFor($confirmedAdmin);
        }
    }
}
