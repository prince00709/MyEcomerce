<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\NewAccessToken;
use Laravel\Sanctum\PersonalAccessToken;

class TokenLifecycleService
{
    public const DEFAULT_EXPIRATION_MINUTES = 1440; // 24 hours

    /**
     * Return the configured finite Sanctum token lifetime in minutes.
     * Misconfigured zero/negative/null values fail safely to the 24h default.
     */
    public function expirationMinutes(): int
    {
        $configured = config('sanctum.expiration');
        if (is_numeric($configured) && (int) $configured > 0) {
            return (int) $configured;
        }

        return self::DEFAULT_EXPIRATION_MINUTES;
    }

    /**
     * Compute the expiration timestamp for a newly issued personal access token.
     */
    public function expiresAt(): Carbon
    {
        return now()->addMinutes($this->expirationMinutes());
    }

    /**
     * Issue a new Sanctum personal access token with an explicit finite expiration.
     *
     * @param  array<int, string>  $abilities
     */
    public function issueToken(User $user, string $name = 'API Token', array $abilities = ['*']): NewAccessToken
    {
        return $user->createToken($name, $abilities, $this->expiresAt());
    }

    /**
     * Determine whether a PersonalAccessToken has expired under either its explicit
     * expires_at column or the configured global Sanctum expiration window.
     */
    public function isTokenExpired(PersonalAccessToken $token): bool
    {
        if ($token->expires_at !== null && $token->expires_at->isPast()) {
            return true;
        }

        if ($token->created_at !== null && $token->created_at->lte(now()->subMinutes($this->expirationMinutes()))) {
            return true;
        }

        return false;
    }

    /**
     * Revoke only the current PersonalAccessToken (safe no-op for stateful cookie sessions).
     */
    public function revokeCurrentToken(User $user): bool
    {
        $current = $user->currentAccessToken();
        if ($current instanceof PersonalAccessToken) {
            return (bool) $user->tokens()->whereKey($current->getKey())->delete();
        }

        return false;
    }

    /**
     * Revoke every Sanctum personal access token belonging to the user.
     */
    public function revokeAllTokens(User $user): int
    {
        return (int) $user->tokens()->delete();
    }

    /**
     * Revoke tokens after a password change. When a user changes their own password
     * using an active PersonalAccessToken, keep only that token and revoke all others.
     * Otherwise (password reset, admin-initiated reset, or cookie session), revoke all tokens.
     */
    public function revokeTokensOnPasswordChange(User $user, ?PersonalAccessToken $keepToken = null): int
    {
        if (
            $keepToken !== null
            && (int) $keepToken->tokenable_id === (int) $user->getKey()
            && $keepToken->tokenable_type === $user->getMorphClass()
        ) {
            return (int) $user->tokens()->where('id', '!=', $keepToken->getKey())->delete();
        }

        return $this->revokeAllTokens($user);
    }

    /**
     * Revoke a specific token by ID strictly owned by the given user.
     * Returns false when the token does not exist or belongs to another user.
     */
    public function revokeTokenForUser(User $user, int $tokenId): bool
    {
        return $user->tokens()
            ->where('id', $tokenId)
            ->delete() > 0;
    }

    /**
     * List safe, non-secret metadata for the user's active tokens.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listTokensForUser(User $user): array
    {
        $current = $user->currentAccessToken();
        $currentId = $current instanceof PersonalAccessToken ? (int) $current->getKey() : null;

        return $user->tokens()
            ->orderByDesc('id')
            ->get(['id', 'name', 'abilities', 'last_used_at', 'expires_at', 'created_at'])
            ->map(function (PersonalAccessToken $token) use ($currentId) {
                $effectiveExpiry = $token->expires_at
                    ?: ($token->created_at ? $token->created_at->copy()->addMinutes($this->expirationMinutes()) : null);

                return [
                    'id' => (int) $token->id,
                    'name' => (string) $token->name,
                    'abilities' => $token->abilities ?? ['*'],
                    'is_current' => $currentId !== null && (int) $token->id === $currentId,
                    'expired' => $this->isTokenExpired($token),
                    'last_used_at' => optional($token->last_used_at)->toIso8601String(),
                    'expires_at' => optional($effectiveExpiry)->toIso8601String(),
                    'created_at' => optional($token->created_at)->toIso8601String(),
                ];
            })
            ->values()
            ->all();
    }
}
