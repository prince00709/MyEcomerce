<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\Country;
use App\Models\CustomerGroup;
use App\Models\User;
use App\Services\TokenLifecycleService;
use App\Services\TwoFactorAuthService;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    use ApiResponseTrait;

    public function login(Request $request)
    {
        $rules = [
            'email' => ['required', 'string'],
            'password' => ['required', 'string'],
            'remember' => ['nullable', 'boolean'],
            'portal' => ['nullable', 'in:customer,seller,admin'],
            'g-recaptcha-response' => ['nullable', 'string'],
        ];
        if ((int) get_setting('google_recaptcha', 0) === 1 && (int) get_setting('recaptcha_customer_login', 1) === 1) {
            $rules['g-recaptcha-response'] = ['required', 'string', new \App\Rules\Recaptcha()];
        }
        $validated = $request->validate($rules);

        $rawIdentifier = trim($validated['email']);
        $isEmail = (bool) filter_var($rawIdentifier, FILTER_VALIDATE_EMAIL);
        $loginField = $isEmail ? 'email' : 'phone';
        $identifier = $isEmail ? strtolower($rawIdentifier) : $rawIdentifier;

        $throttleKey = 'api_v1_login:' . sha1(strtolower($identifier) . '|' . $request->ip());
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return $this->errorResponse(
                str_replace(':seconds', (string) $seconds, translate('Too many login attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $user = $isEmail
            ? User::whereRaw('LOWER(email) = ?', [$identifier])->first()
            : User::where('phone', $identifier)->first();

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            RateLimiter::hit($throttleKey, 60);
            return $this->errorResponse(translate('Invalid login credentials.'), 422, [
                'email' => [translate('These credentials do not match our records.')],
            ]);
        }

        if ($user->banned) {
            return $this->errorResponse(translate('Your account has been banned. Please contact support.'), 403);
        }

        $portal = $validated['portal'] ?? null;
        if ($portal === 'admin' && !in_array($user->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse(translate('This account does not have administrator access.'), 403);
        }
        if ($portal === 'seller' && $user->user_type !== 'seller') {
            return $this->errorResponse(translate('This account does not have seller access.'), 403);
        }

        RateLimiter::clear($throttleKey);

        // Enforce Admin/Staff TOTP 2FA challenge before creating an authenticated session
        $twoFactor = app(TwoFactorAuthService::class);
        if ($twoFactor->isEnabled($user)) {
            $challenge = $twoFactor->createLoginChallenge(
                $user,
                (bool) ($validated['remember'] ?? false),
                (string) $request->ip()
            );

            return $this->successResponse([
                'requires_two_factor' => true,
                'challenge_token' => $challenge['challenge_token'],
                'challenge_expires_in' => $challenge['expires_in'],
                'user' => null,
                'redirect_to' => null,
            ], translate('Two-factor authentication verification is required.'));
        }

        if ($request->hasSession()) {
            $request->session()->forget([
                'impersonator_admin_id',
                'impersonator_admin_name',
                'impersonator_admin_remember',
            ]);
        }

        Auth::guard('web')->login($user, (bool) ($validated['remember'] ?? false));
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->mergeGuestCart($user);

        return $this->successResponse([
            'requires_two_factor' => false,
            'user' => (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'redirect_to' => $this->resolveDashboardPath($user),
        ], translate('Signed in successfully.'));
    }

    public function register(Request $request)
    {
        $rules = [
            'name' => ['required', 'string', 'max:140'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'g-recaptcha-response' => ['nullable', 'string'],
        ];
        if ((int) get_setting('google_recaptcha', 0) === 1 && (int) get_setting('recaptcha_customer_register', 1) === 1) {
            $rules['g-recaptcha-response'] = ['required', 'string', new \App\Rules\Recaptcha()];
        }
        $validated = $request->validate($rules);

        $emailVerificationRequired = (bool) get_setting('email_verification', 0);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'email_verified_at' => $emailVerificationRequired ? null : now(),
            'verification_code' => $emailVerificationRequired ? rand(100000, 999999) : null,
            'account_type' => 'retail',
        ]);
        $user->user_type = 'customer';
        $user->save();

        if ($emailVerificationRequired) {
            try {
                $user->sendEmailVerificationNotification();
            } catch (\Throwable $e) {
                // Allow registration to succeed if local SMTP is unconfigured
            }
        }

        Auth::guard('web')->login($user, true);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
        $this->mergeGuestCart($user);

        return $this->successResponse([
            'user' => (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'redirect_to' => '/customer/dashboard',
        ], translate('Registration completed successfully.'), 201);
    }

    public function registerB2B(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:25'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'company_name' => ['required', 'string', 'max:180'],
            'commercial_registration_no' => ['required', 'string', 'max:60'],
            'vat_number' => ['nullable', 'string', 'max:60'],
            'business_type' => ['required', 'in:wholesaler,retailer,corporate,distributor,workshop,fleet'],
            'country' => ['nullable', 'string', 'max:100'],
            'city' => ['required', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $cleanPhone = preg_replace('/[^\d+]/', '', $validated['phone']) ?? '';
        if ($cleanPhone !== '' && !str_starts_with($cleanPhone, '+')) {
            $defaultDial = preg_replace('/[^\d+]/', '', (string) Settings::get('default_phone_code', '')) ?? '';
            if ($defaultDial !== '') {
                $prefix = str_starts_with($defaultDial, '+') ? $defaultDial : ('+' . $defaultDial);
                $cleanPhone = $prefix . ltrim($cleanPhone, '0+');
            }
        }

        $resolvedCountry = trim((string) ($validated['country'] ?? ''));
        if ($resolvedCountry === '') {
            $defaultCode = strtoupper(trim((string) Settings::get('default_country_code', '')));
            $defaultCountry = $defaultCode !== ''
                ? Country::where('code', $defaultCode)->where('status', 1)->first()
                : Country::where('status', 1)->orderBy('id')->first();
            $resolvedCountry = $defaultCountry?->name ?? 'Bangladesh';
        }

        $groupSlug = match ($validated['business_type']) {
            'distributor' => 'distributor',
            'wholesaler' => 'wholesaler',
            'retailer' => 'retailer',
            'corporate' => 'corporate',
            default => 'retailer',
        };
        $defaultGroup = CustomerGroup::where('slug', $groupSlug)->first()
            ?: CustomerGroup::where('is_default', true)->first();

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $cleanPhone,
            'password' => Hash::make($validated['password']),
            'email_verified_at' => now(),
            'country' => $resolvedCountry,
            'city' => $validated['city'],
            'address' => $validated['address'] ?? null,
            'account_type' => 'business',
            'company_name' => $validated['company_name'],
            'commercial_registration_no' => $validated['commercial_registration_no'],
            'vat_number' => $validated['vat_number'] ?? null,
            'business_type' => $validated['business_type'],
            'b2b_status' => 'pending',
            'customer_group_id' => $defaultGroup?->id,
        ]);
        $user->user_type = 'customer';
        $user->save();

        Auth::guard('web')->login($user, true);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
        $this->mergeGuestCart($user);

        return $this->successResponse([
            'user' => (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'redirect_to' => '/customer/dashboard',
        ], translate('Your B2B business account has been submitted and is pending admin approval.'), 201);
    }

    protected function rejectIfBanned(Request $request, User $user, TokenLifecycleService $tokens): ?\Illuminate\Http\JsonResponse
    {
        if (empty($user->banned)) {
            return null;
        }

        $tokens->revokeAllTokens($user);
        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return $this->errorResponse(translate('Your account has been banned. Please contact support.'), 403);
    }

    public function me(Request $request, TokenLifecycleService $tokens)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }

        if ($denied = $this->rejectIfBanned($request, $user, $tokens)) {
            return $denied;
        }

        return $this->successResponse(
            (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'User retrieved successfully'
        );
    }

    public function logout(Request $request, TokenLifecycleService $tokens)
    {
        $user = $request->user();
        if ($user) {
            $tokens->revokeCurrentToken($user);
        }

        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return $this->successResponse(null, translate('Logged out successfully.'));
    }

    public function listTokens(Request $request, TokenLifecycleService $tokens)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }
        if ($denied = $this->rejectIfBanned($request, $user, $tokens)) {
            return $denied;
        }

        return $this->successResponse([
            'expiration_minutes' => $tokens->expirationMinutes(),
            'tokens' => $tokens->listTokensForUser($user),
        ], translate('Active tokens retrieved.'));
    }

    public function createToken(Request $request, TokenLifecycleService $tokens, TwoFactorAuthService $twoFactor)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }
        if ($denied = $this->rejectIfBanned($request, $user, $tokens)) {
            return $denied;
        }

        $requiresTwoFactor = $twoFactor->isEnabled($user);
        $scope = 'token-create:' . $user->id . '|' . $request->ip();

        if ($requiresTwoFactor && ($wait = $twoFactor->lockoutSecondsRemaining($scope))) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'current_password' => ['required', 'string'],
            'code' => ['nullable', 'string', 'max:16'],
        ]);

        if (!Hash::check($validated['current_password'], (string) $user->password)) {
            if ($requiresTwoFactor) {
                $attempts = $twoFactor->recordFailedVerification($scope);
                if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                    return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
                }
            }
            return $this->errorResponse(translate('Current password is incorrect.'), 422, [
                'current_password' => [translate('Current password is incorrect.')],
            ]);
        }

        if ($requiresTwoFactor) {
            $totpCode = trim((string) ($validated['code'] ?? ''));
            if ($totpCode === '' || !$twoFactor->verifyTotpForUser($user, $totpCode, 1, true)) {
                $attempts = $twoFactor->recordFailedVerification($scope);
                if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                    return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
                }
                return $this->errorResponse(translate('A valid authenticator code is required to issue an API token.'), 422, [
                    'code' => [translate('The provided authenticator code is missing, invalid, or already used.')],
                ]);
            }
            $twoFactor->clearFailedVerifications($scope);
        }

        $issued = $tokens->issueToken($user, trim($validated['name']));

        return $this->successResponse([
            'id' => (int) $issued->accessToken->id,
            'name' => (string) $issued->accessToken->name,
            'token' => $issued->plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => optional($issued->accessToken->expires_at)->toIso8601String(),
        ], translate('API token created. Copy it now as it will not be shown again.'), 201);
    }

    public function revokeToken(Request $request, int $tokenId, TokenLifecycleService $tokens)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }
        if ($denied = $this->rejectIfBanned($request, $user, $tokens)) {
            return $denied;
        }

        $revoked = $tokens->revokeTokenForUser($user, $tokenId);
        if (!$revoked) {
            return $this->errorResponse(translate('Token not found.'), 404);
        }

        return $this->successResponse(null, translate('Token revoked successfully.'));
    }

    public function revokeOtherTokens(Request $request, TokenLifecycleService $tokens)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }
        if ($denied = $this->rejectIfBanned($request, $user, $tokens)) {
            return $denied;
        }

        $current = $user->currentAccessToken();
        $keep = $current instanceof \Laravel\Sanctum\PersonalAccessToken ? $current : null;
        $revokedCount = $tokens->revokeTokensOnPasswordChange($user, $keep);

        return $this->successResponse([
            'revoked_count' => $revokedCount,
        ], translate('Other API tokens revoked successfully.'));
    }

    public function stopImpersonation(Request $request, TokenLifecycleService $tokens)
    {
        if (!$request->hasSession()) {
            return $this->errorResponse('No active admin impersonation session.', 403);
        }

        $adminId = $request->session()->pull('impersonator_admin_id');
        $request->session()->forget('impersonator_admin_name');
        $wasRemembered = (bool) $request->session()->pull('impersonator_admin_remember', false);
        $returnUrl = (string) $request->session()->pull('impersonator_return_url', '/admin/customers');

        if (!$adminId) {
            return $this->errorResponse('No active admin impersonation session.', 403);
        }

        $admin = User::whereIn('user_type', ['admin', 'staff'])->find((int) $adminId);
        if (!$admin || !empty($admin->banned)) {
            if ($admin) {
                $tokens->revokeAllTokens($admin);
            }
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
            return $this->errorResponse(
                translate('Your administrator account is banned or no longer eligible to sign in.'),
                403
            );
        }

        Auth::guard('web')->login($admin, $wasRemembered);
        if ($request->hasSession()) {
            $request->session()->regenerate();
            $request->session()->save();
        }

        return $this->successResponse([
            'user' => (new UserResource($admin->load(['shop', 'customerGroup'])))->resolve(),
            'redirect' => $returnUrl ?: '/admin/customers',
        ], 'Returned to Admin Portal');
    }

    public function forgotPassword(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $user = User::where('email', $validated['email'])->first();
        if ($user) {
            $code = (string) rand(100000, 999999);
            $user->verification_code = $code;
            $user->save();
            try {
                $user->notify(new \App\Notifications\AppEmailVerificationNotification());
            } catch (\Throwable $e) {
                // Swallow local SMTP misconfiguration while preserving uniform response
            }
        }

        return $this->successResponse(
            ['email' => $validated['email']],
            translate('If an account exists with this email, a password reset code has been sent.')
        );
    }

    public function resetPassword(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'code' => ['required', 'string'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        $user = User::where('email', $validated['email'])
            ->where('verification_code', $validated['code'])
            ->first();

        if (!$user) {
            return $this->errorResponse(translate('Invalid email or reset verification code.'), 422, [
                'code' => [translate('The verification code is invalid or expired.')],
            ]);
        }

        $user->password = Hash::make($validated['password']);
        $user->verification_code = null;
        $user->save();

        app(TokenLifecycleService::class)->revokeAllTokens($user);

        return $this->successResponse(null, translate('Password has been reset successfully. You can now sign in.'));
    }

    protected function mergeGuestCart(User $user): void
    {
        $tempUserId = Session::get('temp_user_id');
        if (!$tempUserId) {
            return;
        }

        $guestItems = Cart::where('temp_user_id', $tempUserId)->get();
        foreach ($guestItems as $guestItem) {
            $existing = Cart::where('user_id', $user->id)
                ->where('product_id', $guestItem->product_id)
                ->where('variation', $guestItem->variation)
                ->first();

            if ($existing) {
                $existing->quantity += $guestItem->quantity;
                $existing->save();
                $guestItem->delete();
            } else {
                $guestItem->user_id = $user->id;
                $guestItem->temp_user_id = null;
                $guestItem->save();
            }
        }

        Session::forget('temp_user_id');
    }

    protected function resolveDashboardPath(User $user): string
    {
        return match ($user->user_type) {
            'admin', 'staff' => '/admin/dashboard',
            'seller' => '/seller/dashboard',
            default => '/customer/dashboard',
        };
    }
}
