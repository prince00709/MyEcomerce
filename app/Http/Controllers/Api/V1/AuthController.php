<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\CustomerGroup;
use App\Models\User;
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

        $request->session()->forget([
            'impersonator_admin_id',
            'impersonator_admin_name',
            'impersonator_admin_remember',
        ]);

        Auth::guard('web')->login($user, (bool) ($validated['remember'] ?? false));
        $request->session()->regenerate();

        $this->mergeGuestCart($user);

        return $this->successResponse([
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
        $request->session()->regenerate();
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
            'business_type' => ['required', 'in:wholesaler,retailer,workshop,distributor,fleet'],
            'city' => ['required', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $cleanPhone = preg_replace('/[^\d+]/', '', $validated['phone']);
        if (!str_starts_with($cleanPhone, '+966')) {
            $cleanPhone = '+966' . ltrim($cleanPhone, '0+');
        }

        $groupSlug = match ($validated['business_type']) {
            'distributor' => 'distributor',
            'wholesaler' => 'wholesaler',
            'retailer' => 'retailer',
            default => 'workshop',
        };
        $defaultGroup = CustomerGroup::where('slug', $groupSlug)->first()
            ?: CustomerGroup::where('is_default', true)->first();

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $cleanPhone,
            'password' => Hash::make($validated['password']),
            'email_verified_at' => now(),
            'country' => 'Saudi Arabia',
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
        $request->session()->regenerate();
        $this->mergeGuestCart($user);

        return $this->successResponse([
            'user' => (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'redirect_to' => '/customer/dashboard',
        ], translate('Your B2B business account has been submitted and is pending admin approval.'), 201);
    }

    public function me(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated.', 401);
        }

        return $this->successResponse(
            (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            'User retrieved successfully'
        );
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->successResponse(null, translate('Logged out successfully.'));
    }

    public function stopImpersonation(Request $request)
    {
        $adminId = $request->session()->pull('impersonator_admin_id');
        $request->session()->forget('impersonator_admin_name');
        $wasRemembered = (bool) $request->session()->pull('impersonator_admin_remember', false);
        $returnUrl = (string) $request->session()->pull('impersonator_return_url', '/admin/customers');

        if (!$adminId) {
            return $this->errorResponse('No active admin impersonation session.', 403);
        }

        $admin = User::whereIn('user_type', ['admin', 'staff'])->findOrFail((int) $adminId);
        Auth::guard('web')->login($admin, $wasRemembered);
        $request->session()->save();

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
