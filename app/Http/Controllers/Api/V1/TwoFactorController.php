<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\User;
use App\Services\TokenLifecycleService;
use App\Services\TwoFactorAuthService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Session;
use Laravel\Sanctum\PersonalAccessToken;

class TwoFactorController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private TwoFactorAuthService $twoFactor,
        private TokenLifecycleService $tokens
    ) {
    }

    /**
     * GET /api/v1/auth/two-factor/status
     * Strictly scoped to the authenticated Admin/Staff account.
     */
    public function status(Request $request)
    {
        $user = $request->user();
        if (!$this->twoFactor->isEligibleUser($user)) {
            return $this->errorResponse(translate('Two-factor authentication is only available for administrator and staff accounts.'), 403);
        }
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        return $this->successResponse([
            'enabled' => $this->twoFactor->isEnabled($user),
            'pending_setup' => $this->twoFactor->hasPendingSetup($user),
            'confirmed_at' => optional($user->two_factor_confirmed_at)->toIso8601String(),
            'recovery_codes_remaining' => $this->twoFactor->isEnabled($user)
                ? $this->twoFactor->remainingRecoveryCodesCount($user)
                : 0,
        ]);
    }

    /**
     * POST /api/v1/auth/two-factor/setup
     * Generates a fresh encrypted TOTP secret for enrollment (not enabled until confirmed).
     */
    public function setup(Request $request)
    {
        $user = $request->user();
        if (!$this->twoFactor->isEligibleUser($user)) {
            return $this->errorResponse(translate('Two-factor authentication is only available for administrator and staff accounts.'), 403);
        }
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        $scope = 'setup:' . $user->id . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($scope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
        ]);

        if (!Hash::check($validated['current_password'], (string) $user->password)) {
            $attempts = $this->twoFactor->recordFailedVerification($scope);
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                return $this->errorResponse(
                    translate('Too many verification attempts. Please try again later.'),
                    429
                );
            }
            return $this->errorResponse(translate('Current password is incorrect.'), 422, [
                'current_password' => [translate('Current password is incorrect.')],
            ]);
        }

        $this->twoFactor->clearFailedVerifications($scope);

        if ($this->twoFactor->isEnabled($user)) {
            return $this->errorResponse(translate('Two-factor authentication is already enabled. Disable it first to reconfigure.'), 422);
        }

        $secret = $this->twoFactor->generateSecret();
        $user->two_factor_secret = $this->twoFactor->encryptSecret($secret);
        $user->two_factor_recovery_codes = null;
        $user->two_factor_confirmed_at = null;
        $user->save();

        $otpauthUri = $this->twoFactor->buildOtpAuthUri($user, $secret);
        $qrSvg = $this->twoFactor->renderQrSvg($otpauthUri);

        return $this->successResponse([
            'secret' => $secret,
            'otpauth_uri' => $otpauthUri,
            'qr_svg' => $qrSvg,
            'pending_setup' => true,
        ], translate('Scan the QR code with your authenticator app and enter the 6-digit verification code to enable 2FA.'));
    }

    /**
     * POST /api/v1/auth/two-factor/confirm
     * Verifies the initial TOTP code, enables 2FA, and returns one-time recovery codes.
     */
    public function confirm(Request $request)
    {
        $user = $request->user();
        if (!$this->twoFactor->isEligibleUser($user)) {
            return $this->errorResponse(translate('Two-factor authentication is only available for administrator and staff accounts.'), 403);
        }
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        $scope = 'confirm:' . $user->id . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($scope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:16'],
        ]);

        if (!$this->twoFactor->hasPendingSetup($user)) {
            return $this->errorResponse(translate('No pending two-factor setup found. Start setup first.'), 422);
        }

        if (!$this->twoFactor->verifyTotpForUser($user, $validated['code'])) {
            $attempts = $this->twoFactor->recordFailedVerification($scope);
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
            }
            return $this->errorResponse(translate('Invalid verification code. Please check your authenticator app and try again.'), 422, [
                'code' => [translate('The verification code is invalid.')],
            ]);
        }

        $this->twoFactor->clearFailedVerifications($scope);

        $recovery = $this->twoFactor->generateRecoveryCodes();
        $user->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $user->two_factor_confirmed_at = now();
        $user->save();

        return $this->successResponse([
            'enabled' => true,
            'confirmed_at' => optional($user->two_factor_confirmed_at)->toIso8601String(),
            'recovery_codes' => $recovery['plain'],
            'recovery_codes_remaining' => count($recovery['plain']),
        ], translate('Two-factor authentication has been enabled. Save your recovery codes now — they will not be shown again.'));
    }

    /**
     * POST /api/v1/auth/two-factor/recovery-codes
     * Regenerates fresh recovery codes (invalidating all prior codes) and displays them once.
     */
    public function regenerateRecoveryCodes(Request $request)
    {
        $user = $request->user();
        if (!$this->twoFactor->isEligibleUser($user)) {
            return $this->errorResponse(translate('Two-factor authentication is only available for administrator and staff accounts.'), 403);
        }
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }
        if (!$this->twoFactor->isEnabled($user)) {
            return $this->errorResponse(translate('Two-factor authentication is not enabled on this account.'), 422);
        }

        $scope = 'regen:' . $user->id . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($scope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'code' => ['required', 'string', 'max:16'],
        ]);

        if (!Hash::check($validated['current_password'], (string) $user->password)) {
            $attempts = $this->twoFactor->recordFailedVerification($scope);
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
            }
            return $this->errorResponse(translate('Current password is incorrect.'), 422, [
                'current_password' => [translate('Current password is incorrect.')],
            ]);
        }

        if (!$this->twoFactor->verifyTotpForUser($user, $validated['code'])) {
            $attempts = $this->twoFactor->recordFailedVerification($scope);
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
            }
            return $this->errorResponse(translate('Invalid authenticator code.'), 422, [
                'code' => [translate('The verification code is invalid.')],
            ]);
        }

        $this->twoFactor->clearFailedVerifications($scope);

        $recovery = $this->twoFactor->generateRecoveryCodes();
        $user->two_factor_recovery_codes = $recovery['encrypted_hashes'];
        $user->save();

        return $this->successResponse([
            'recovery_codes' => $recovery['plain'],
            'recovery_codes_remaining' => count($recovery['plain']),
        ], translate('New recovery codes generated. Previous recovery codes have been invalidated.'));
    }

    /**
     * POST /api/v1/auth/two-factor/disable
     * Disables 2FA for the authenticated Admin/Staff account after verifying password + TOTP/recovery code.
     */
    public function disable(Request $request)
    {
        $user = $request->user();
        if (!$this->twoFactor->isEligibleUser($user)) {
            return $this->errorResponse(translate('Two-factor authentication is only available for administrator and staff accounts.'), 403);
        }
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }
        if (!$this->twoFactor->isEnabled($user) && !$this->twoFactor->hasPendingSetup($user)) {
            return $this->errorResponse(translate('Two-factor authentication is not enabled on this account.'), 422);
        }

        $scope = 'disable:' . $user->id . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($scope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'code' => ['nullable', 'string', 'max:16'],
            'recovery_code' => ['nullable', 'string', 'max:32'],
        ]);

        if (!Hash::check($validated['current_password'], (string) $user->password)) {
            $attempts = $this->twoFactor->recordFailedVerification($scope);
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
            }
            return $this->errorResponse(translate('Current password is incorrect.'), 422, [
                'current_password' => [translate('Current password is incorrect.')],
            ]);
        }

        // If 2FA is already confirmed, require a valid TOTP or recovery code to disable it.
        if ($this->twoFactor->isEnabled($user)) {
            $verified = false;
            if (!empty($validated['code'])) {
                $verified = $this->twoFactor->verifyTotpForUser($user, (string) $validated['code']);
            } elseif (!empty($validated['recovery_code'])) {
                $verified = $this->twoFactor->consumeRecoveryCode($user, (string) $validated['recovery_code']);
            }

            if (!$verified) {
                $attempts = $this->twoFactor->recordFailedVerification($scope);
                if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                    return $this->errorResponse(translate('Too many verification attempts. Please try again later.'), 429);
                }
                return $this->errorResponse(translate('A valid authenticator code or recovery code is required to disable 2FA.'), 422, [
                    'code' => [translate('Invalid authenticator or recovery code.')],
                ]);
            }
        }

        $this->twoFactor->clearFailedVerifications($scope);

        $current = $user->currentAccessToken();
        $keep = $current instanceof PersonalAccessToken ? $current : null;
        $this->twoFactor->resetTwoFactor($user, 'self:' . $user->email, 'Disabled by account owner', false);
        $this->tokens->revokeTokensOnPasswordChange($user, $keep);

        return $this->successResponse([
            'enabled' => false,
            'pending_setup' => false,
            'recovery_codes_remaining' => 0,
        ], translate('Two-factor authentication has been disabled.'));
    }

    /**
     * POST /api/v1/auth/two-factor/challenge
     * Completes an Admin/Staff login challenge with a TOTP code or single-use recovery code.
     */
    public function challenge(Request $request)
    {
        $validated = $request->validate([
            'challenge_token' => ['required', 'string', 'min:32', 'max:128'],
            'code' => ['nullable', 'string', 'max:16'],
            'recovery_code' => ['nullable', 'string', 'max:32'],
        ]);

        if (empty($validated['code']) && empty($validated['recovery_code'])) {
            return $this->errorResponse(translate('Please enter an authenticator code or recovery code.'), 422, [
                'code' => [translate('A verification code is required.')],
            ]);
        }

        $challengeToken = (string) $validated['challenge_token'];
        $challengeScope = 'challenge:' . hash('sha256', $challengeToken) . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($challengeScope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many failed verification attempts. Please sign in again in :seconds seconds.')),
                429
            );
        }

        $challenge = $this->twoFactor->getLoginChallenge($challengeToken);
        if (!$challenge || empty($challenge['user_id'])) {
            return $this->errorResponse(translate('Your two-factor verification session has expired. Please sign in again.'), 422);
        }

        $userId = (int) $challenge['user_id'];
        $userScope = 'challenge-user:' . $userId . '|' . $request->ip();
        if ($wait = $this->twoFactor->lockoutSecondsRemaining($userScope)) {
            return $this->errorResponse(
                str_replace(':seconds', (string) $wait, translate('Too many failed verification attempts. Please try again in :seconds seconds.')),
                429
            );
        }

        $user = User::find($userId);
        if (!$user || !$this->twoFactor->isEligibleUser($user) || !$this->twoFactor->isEnabled($user)) {
            $this->twoFactor->consumeLoginChallenge($challengeToken);
            return $this->errorResponse(translate('Your two-factor verification session is no longer valid. Please sign in again.'), 422);
        }

        if (!empty($user->banned)) {
            $this->twoFactor->consumeLoginChallenge($challengeToken);
            $this->tokens->revokeAllTokens($user);
            return $this->errorResponse(translate('Your account has been banned. Please contact support.'), 403);
        }

        $usedRecoveryCode = false;
        $verified = false;
        if (!empty($validated['code'])) {
            $verified = $this->twoFactor->verifyTotpForUser($user, (string) $validated['code'], 1, true);
        } elseif (!empty($validated['recovery_code'])) {
            $verified = $this->twoFactor->consumeRecoveryCode($user, (string) $validated['recovery_code']);
            $usedRecoveryCode = $verified;
        }

        if (!$verified) {
            $attempts = max(
                $this->twoFactor->recordFailedVerification($challengeScope),
                $this->twoFactor->recordFailedVerification($userScope)
            );
            if ($attempts >= TwoFactorAuthService::MAX_FAILED_ATTEMPTS) {
                $this->twoFactor->consumeLoginChallenge($challengeToken);
                return $this->errorResponse(translate('Too many failed verification attempts. Please sign in again later.'), 429);
            }

            return $this->errorResponse(translate('Invalid verification code.'), 422, [
                'code' => [translate('The provided verification code is invalid or already used.')],
            ]);
        }

        // Atomically consume the single-use challenge before creating the session
        $consumed = $this->twoFactor->consumeLoginChallenge($challengeToken);
        if (!$consumed) {
            return $this->errorResponse(translate('This verification challenge has already been used. Please sign in again.'), 422);
        }

        $this->twoFactor->clearFailedVerifications($challengeScope);
        $this->twoFactor->clearFailedVerifications($userScope);

        if ($request->hasSession()) {
            $request->session()->forget([
                'impersonator_admin_id',
                'impersonator_admin_name',
                'impersonator_admin_remember',
            ]);
        }

        Auth::guard('web')->login($user, (bool) ($consumed['remember'] ?? false));
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->mergeGuestCart($user);
        $user = $user->fresh(['shop', 'customerGroup']);

        return $this->successResponse([
            'requires_two_factor' => false,
            'used_recovery_code' => $usedRecoveryCode,
            'recovery_codes_remaining' => $this->twoFactor->remainingRecoveryCodesCount($user),
            'user' => (new UserResource($user))->resolve(),
            'redirect_to' => '/admin/dashboard',
        ], translate('Signed in successfully.'));
    }

    private function mergeGuestCart(User $user): void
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
}
