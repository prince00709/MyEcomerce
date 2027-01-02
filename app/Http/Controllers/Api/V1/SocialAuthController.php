<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Cart;
use App\Models\User;
use App\Services\SocialConfig;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Session;
use Laravel\Socialite\Facades\Socialite;

/**
 * Independent social OAuth controller replacing legacy Auth\LoginController on active web.php OAuth routes.
 * Zero coupling to CoreComponentRepository, App\Utility, or app/Http/Helpers.php.
 */
class SocialAuthController extends Controller
{
    private const ALLOWED_PROVIDERS = ['google', 'facebook', 'twitter', 'apple'];

    public function redirectToProvider(Request $request, string $provider)
    {
        if (!in_array($provider, self::ALLOWED_PROVIDERS, true)) {
            return response('Unsupported social provider.', 404);
        }

        if ($request->query('query') === 'mobile_app') {
            $request->session()->put('login_from', 'mobile_app');
        }

        $redirect = (string) $request->query('redirect', '');
        if ($redirect !== '' || $request->query('from') === 'frontend') {
            if ($redirect !== '' && str_starts_with($redirect, '/') && !str_starts_with($redirect, '//')) {
                $request->session()->put('social_frontend_redirect', $redirect);
            }
            $request->session()->put('social_from_frontend', true);
        }

        try {
            SocialConfig::apply();
            if (trim((string) config('services.' . $provider . '.client_id')) === '') {
                return $this->socialFailureRedirect();
            }

            if ($provider === 'apple') {
                return Socialite::driver('sign-in-with-apple')
                    ->scopes(['name', 'email'])
                    ->redirect();
            }

            return Socialite::driver($provider)->redirect();
        } catch (\Throwable) {
            return $this->socialFailureRedirect();
        }
    }

    public function handleProviderCallback(Request $request, string $provider)
    {
        if (!in_array($provider, self::ALLOWED_PROVIDERS, true)) {
            return response('Unsupported social provider.', 404);
        }

        if ($request->session()->get('login_from') === 'mobile_app') {
            $request->session()->forget('login_from');
            return response()->json([
                'result' => $provider !== '',
                'provider' => $provider,
            ]);
        }

        try {
            SocialConfig::apply();
            $socialUser = $provider === 'twitter'
                ? Socialite::driver('twitter')->user()
                : Socialite::driver($provider)->stateless()->user();
        } catch (\Throwable) {
            return $this->socialFailureRedirect();
        }

        return $this->completeSocialLogin($request, $socialUser, $provider, false);
    }

    public function handleAppleCallback(Request $request)
    {
        try {
            SocialConfig::apply();
            $socialUser = Socialite::driver('sign-in-with-apple')->user();
        } catch (\Throwable) {
            return $this->socialFailureRedirect();
        }

        return $this->completeSocialLogin($request, $socialUser, 'apple', true);
    }

    private function completeSocialLogin(Request $request, object $socialUser, string $provider, bool $isApple)
    {
        $verifiedProviderId = trim((string) ($socialUser->id ?? ''));
        if ($verifiedProviderId === '') {
            return $this->socialFailureRedirect();
        }

        $isDisallowed = static fn (?User $candidate): bool =>
            $candidate !== null && (
                in_array($candidate->user_type, ['admin', 'staff'], true)
                || !empty($candidate->banned)
            );

        $existingByProvider = User::where('provider_id', $verifiedProviderId)->first();
        $authenticatedUser = null;

        if ($existingByProvider) {
            if ($isDisallowed($existingByProvider)) {
                return $this->socialFailureRedirect();
            }

            $existingByProvider->access_token = $socialUser->token ?? null;
            if ($isApple) {
                $existingByProvider->refresh_token = $socialUser->refreshToken ?? null;
                $rawApple = is_array($socialUser->user ?? null) ? $socialUser->user : [];
                if (!isset($rawApple['is_private_email']) && !empty($socialUser->email)) {
                    $existingByProvider->email = $socialUser->email;
                }
            }
            $existingByProvider->save();
            $authenticatedUser = $existingByProvider;
        } else {
            $email = trim((string) ($socialUser->email ?? ''));
            $existingByEmail = $email !== ''
                ? User::whereRaw('LOWER(email) = ?', [strtolower($email)])->first()
                : null;

            if ($existingByEmail) {
                if ($isDisallowed($existingByEmail)) {
                    return $this->socialFailureRedirect();
                }

                // Require explicit provider email-verification claim before linking existing account
                $rawUser = is_array($socialUser->user ?? null) ? $socialUser->user : [];
                $isVerified = static fn (mixed $v): bool =>
                    $v === true || $v === 'true' || $v === 1 || $v === '1';

                $emailVerified = $isVerified($rawUser['email_verified'] ?? null)
                    || $isVerified($rawUser['verified_email'] ?? null)
                    || $isVerified($rawUser['verified'] ?? null);

                if (!$emailVerified) {
                    return $this->socialFailureRedirect();
                }

                $existingByEmail->provider_id = $verifiedProviderId;
                $existingByEmail->provider = $provider;
                $existingByEmail->access_token = $socialUser->token ?? null;
                if ($isApple) {
                    $existingByEmail->refresh_token = $socialUser->refreshToken ?? null;
                }
                $existingByEmail->save();
                $authenticatedUser = $existingByEmail;
            } else {
                $newUser = new User();
                $newUser->user_type = 'customer';
                $newUser->name = trim((string) ($socialUser->name ?? '')) ?: ($isApple ? 'Apple User' : 'Customer');
                $newUser->email = $email !== '' ? $email : null;
                $newUser->email_verified_at = now();
                $newUser->provider_id = $verifiedProviderId;
                $newUser->provider = $provider;
                $newUser->access_token = $socialUser->token ?? null;
                if ($isApple) {
                    $newUser->refresh_token = $socialUser->refreshToken ?? null;
                }
                $newUser->save();
                $authenticatedUser = $newUser;
            }
        }

        if ($request->hasSession()) {
            $request->session()->forget([
                'impersonator_admin_id',
                'impersonator_admin_name',
                'impersonator_admin_remember',
            ]);
        }

        Auth::guard('web')->login($authenticatedUser, true);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->mergeGuestCart($authenticatedUser);

        $frontend = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/');

        if ($request->hasSession() && $request->session()->pull('social_from_frontend')) {
            $target = (string) $request->session()->pull('social_frontend_redirect', '/');
            if ($target === '' || !str_starts_with($target, '/') || str_starts_with($target, '//')) {
                $target = '/';
            }
            return redirect($frontend . $target);
        }

        $defaultPath = $authenticatedUser->user_type === 'seller'
            ? '/seller/dashboard'
            : '/customer/dashboard';

        return redirect($frontend . $defaultPath);
    }

    private function mergeGuestCart(User $user): void
    {
        $tempUserId = Session::get('temp_user_id');
        if (!$tempUserId) {
            return;
        }

        Cart::where('user_id', $user->id)->delete();
        Cart::where('temp_user_id', $tempUserId)->update([
            'user_id' => $user->id,
            'temp_user_id' => null,
        ]);
        Session::forget('temp_user_id');
    }

    private function socialFailureRedirect()
    {
        $frontend = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/');
        session()->forget('social_from_frontend');
        $target = (string) session()->pull('social_frontend_redirect', '/login');
        if ($target === '' || !str_starts_with($target, '/') || str_starts_with($target, '//')) {
            $target = '/login';
        }
        $separator = str_contains($target, '?') ? '&' : '?';

        return redirect($frontend . $target . $separator . 'social_error=1');
    }
}
