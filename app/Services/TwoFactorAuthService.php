<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Schema;
use SimpleSoftwareIO\QrCode\Facades\QrCode;

class TwoFactorAuthService
{
    public const TOTP_PERIOD_SECONDS = 30;
    public const TOTP_DIGITS = 6;
    public const CHALLENGE_TTL_SECONDS = 300; // 5 minutes
    public const MAX_FAILED_ATTEMPTS = 5;
    public const LOCKOUT_SECONDS = 900; // 15 minutes
    public const RECOVERY_CODE_COUNT = 8;

    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    private const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function isEligibleUser(?User $user): bool
    {
        return $user !== null && in_array($user->user_type, ['admin', 'staff'], true);
    }

    public function isEnabled(?User $user): bool
    {
        return $this->isEligibleUser($user)
            && !empty($user->two_factor_secret)
            && $user->two_factor_confirmed_at !== null;
    }

    public function hasPendingSetup(?User $user): bool
    {
        return $this->isEligibleUser($user)
            && !empty($user->two_factor_secret)
            && $user->two_factor_confirmed_at === null;
    }

    /**
     * Generate a cryptographically random 160-bit Base32 TOTP secret (RFC 4648 / RFC 6238).
     */
    public function generateSecret(int $byteLength = 20): string
    {
        $bytes = random_bytes(max(20, $byteLength));
        return $this->base32Encode($bytes);
    }

    public function encryptSecret(string $base32Secret): string
    {
        return Crypt::encryptString($base32Secret);
    }

    public function decryptSecret(User $user): ?string
    {
        if (empty($user->two_factor_secret)) {
            return null;
        }

        try {
            $secret = Crypt::decryptString((string) $user->two_factor_secret);
            return trim($secret) !== '' ? trim($secret) : null;
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Compute a 6-digit RFC 6238 TOTP code for a given Base32 secret and 30s time slice.
     */
    public function codeForTimeSlice(string $base32Secret, int $timeSlice): string
    {
        $binaryKey = $this->base32Decode($base32Secret);
        if ($binaryKey === '') {
            return '';
        }

        $counter = pack('N*', 0, $timeSlice);
        $hash = hash_hmac('sha1', $counter, $binaryKey, true);
        $offset = ord($hash[19]) & 0x0F;

        $binary = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);

        $otp = $binary % (10 ** self::TOTP_DIGITS);

        return str_pad((string) $otp, self::TOTP_DIGITS, '0', STR_PAD_LEFT);
    }

    /**
     * Generate the current valid TOTP code for a Base32 secret (useful for verification & tests).
     */
    public function currentCode(string $base32Secret, ?int $timestamp = null): string
    {
        $ts = $timestamp ?? time();
        $slice = (int) floor($ts / self::TOTP_PERIOD_SECONDS);
        return $this->codeForTimeSlice($base32Secret, $slice);
    }

    /**
     * Verify a 6-digit TOTP code for the given user with constant-time comparison
     * and single-use replay prevention per 30-second time slice.
     */
    public function verifyTotpForUser(User $user, string $rawCode, int $window = 1, bool $preventReplay = true, ?int $timestamp = null): bool
    {
        $code = preg_replace('/[\s-]+/', '', trim($rawCode));
        if (!is_string($code) || !preg_match('/^\d{6}$/', $code)) {
            return false;
        }

        $secret = $this->decryptSecret($user);
        if ($secret === null) {
            return false;
        }

        $ts = $timestamp ?? time();
        $currentSlice = (int) floor($ts / self::TOTP_PERIOD_SECONDS);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $slice = $currentSlice + $offset;
            if ($slice < 0) {
                continue;
            }

            $expected = $this->codeForTimeSlice($secret, $slice);
            if ($expected !== '' && hash_equals($expected, $code)) {
                if ($preventReplay) {
                    $replayKey = "2fa:used_slice:{$user->id}:{$slice}";
                    if (!Cache::add($replayKey, 1, now()->addSeconds(self::TOTP_PERIOD_SECONDS * 4))) {
                        return false;
                    }
                }
                return true;
            }
        }

        return false;
    }

    /**
     * Build standard otpauth:// URI compatible with Google Authenticator, Authy, 1Password, Microsoft Authenticator.
     */
    public function buildOtpAuthUri(User $user, string $base32Secret): string
    {
        $issuer = trim((string) get_setting('website_name', config('app.name', 'ecomerceNext')));
        if ($issuer === '') {
            $issuer = 'ecomerceNext';
        }
        $account = (string) ($user->email ?: ('user-' . $user->id));
        $label = rawurlencode($issuer . ':' . $account);

        return sprintf(
            'otpauth://totp/%s?secret=%s&issuer=%s&algorithm=SHA1&digits=%d&period=%d',
            $label,
            rawurlencode($base32Secret),
            rawurlencode($issuer),
            self::TOTP_DIGITS,
            self::TOTP_PERIOD_SECONDS
        );
    }

    /**
     * Render an offline SVG QR code for the otpauth:// URI using installed simple-qrcode.
     */
    public function renderQrSvg(string $otpauthUri): string
    {
        try {
            return (string) QrCode::format('svg')->size(220)->margin(1)->generate($otpauthUri);
        } catch (\Throwable) {
            return '';
        }
    }

    /**
     * Generate fresh recovery codes (plaintext returned once; only encrypted hashes stored).
     *
     * @return array{plain: array<int, string>, encrypted_hashes: string}
     */
    public function generateRecoveryCodes(int $count = self::RECOVERY_CODE_COUNT): array
    {
        $plain = [];
        $hashes = [];
        $alphaLen = strlen(self::RECOVERY_ALPHABET);

        for ($i = 0; $i < $count; $i++) {
            $raw = '';
            for ($j = 0; $j < 12; $j++) {
                $raw .= self::RECOVERY_ALPHABET[random_int(0, $alphaLen - 1)];
            }
            $formatted = substr($raw, 0, 4) . '-' . substr($raw, 4, 4) . '-' . substr($raw, 8, 4);
            $plain[] = $formatted;
            $hashes[] = Hash::make($raw);
        }

        return [
            'plain' => $plain,
            'encrypted_hashes' => Crypt::encryptString((string) json_encode($hashes)),
        ];
    }

    public function remainingRecoveryCodesCount(User $user): int
    {
        return count($this->decryptRecoveryHashes($user));
    }

    /**
     * Atomically verify and consume a single-use recovery code under row lock.
     */
    public function consumeRecoveryCode(User $user, string $rawCode): bool
    {
        $normalized = strtoupper((string) preg_replace('/[^A-Z0-9]/i', '', trim($rawCode)));
        if (strlen($normalized) < 8) {
            return false;
        }

        return (bool) DB::transaction(function () use ($user, $normalized) {
            $locked = User::whereKey($user->getKey())->lockForUpdate()->first();
            if (!$locked || empty($locked->two_factor_recovery_codes)) {
                return false;
            }

            $hashes = $this->decryptRecoveryHashes($locked);
            if (empty($hashes)) {
                return false;
            }

            $matchedIndex = null;
            foreach ($hashes as $idx => $hashed) {
                if (is_string($hashed) && Hash::check($normalized, $hashed)) {
                    $matchedIndex = $idx;
                    break;
                }
            }

            if ($matchedIndex === null) {
                return false;
            }

            unset($hashes[$matchedIndex]);
            $remaining = array_values($hashes);
            $locked->two_factor_recovery_codes = Crypt::encryptString((string) json_encode($remaining));
            $locked->save();

            return true;
        });
    }

    /**
     * Create a short-lived, single-use login challenge token stored hashed in Cache.
     *
     * @return array{challenge_token: string, expires_in: int}
     */
    public function createLoginChallenge(User $user, bool $remember, string $ip): array
    {
        $token = bin2hex(random_bytes(32));
        $cacheKey = $this->challengeCacheKey($token);

        Cache::put($cacheKey, [
            'user_id' => (int) $user->getKey(),
            'remember' => $remember,
            'ip' => $ip,
            'created_at' => now()->timestamp,
        ], now()->addSeconds(self::CHALLENGE_TTL_SECONDS));

        return [
            'challenge_token' => $token,
            'expires_in' => self::CHALLENGE_TTL_SECONDS,
        ];
    }

    public function getLoginChallenge(string $token): ?array
    {
        if (trim($token) === '') {
            return null;
        }
        $data = Cache::get($this->challengeCacheKey($token));
        return is_array($data) ? $data : null;
    }

    public function consumeLoginChallenge(string $token): ?array
    {
        if (trim($token) === '') {
            return null;
        }
        $data = Cache::pull($this->challengeCacheKey($token));
        return is_array($data) ? $data : null;
    }

    public function lockoutKey(string $scope): string
    {
        return '2fa:lockout:' . sha1($scope);
    }

    public function lockoutSecondsRemaining(string $scope): int
    {
        $key = $this->lockoutKey($scope);
        if (RateLimiter::tooManyAttempts($key, self::MAX_FAILED_ATTEMPTS)) {
            return max(1, RateLimiter::availableIn($key));
        }
        return 0;
    }

    public function recordFailedVerification(string $scope): int
    {
        $key = $this->lockoutKey($scope);
        RateLimiter::hit($key, self::LOCKOUT_SECONDS);
        return RateLimiter::attempts($key);
    }

    public function clearFailedVerifications(string $scope): void
    {
        RateLimiter::clear($this->lockoutKey($scope));
    }

    /**
     * Reset 2FA for an admin or staff account, revoke active tokens, and log an audit entry
     * without ever recording secrets or recovery codes.
     */
    public function resetTwoFactor(User $user, string $actor = 'self', ?string $reason = null, bool $revokeAllTokens = true): void
    {
        DB::transaction(function () use ($user, $revokeAllTokens) {
            $user->two_factor_secret = null;
            $user->two_factor_recovery_codes = null;
            $user->two_factor_confirmed_at = null;
            $user->save();

            if ($revokeAllTokens) {
                app(TokenLifecycleService::class)->revokeAllTokens($user);
            }
        });

        Log::warning('Admin/Staff two-factor authentication reset.', [
            'target_user_id' => (int) $user->getKey(),
            'target_email' => (string) $user->email,
            'target_user_type' => (string) $user->user_type,
            'actor' => $actor,
            'reason' => $reason ?: 'unspecified',
            'timestamp' => now()->toIso8601String(),
        ]);

        try {
            if (Schema::hasTable('module_logs')) {
                DB::table('module_logs')->insert([
                    'module_key' => 'security_2fa',
                    'action' => 'two_factor_reset',
                    'user_id' => (int) $user->getKey(),
                    'user_name' => (string) $actor,
                    'details' => json_encode([
                        'target_user_id' => (int) $user->getKey(),
                        'target_email' => (string) $user->email,
                        'target_user_type' => (string) $user->user_type,
                        'reason' => $reason ?: 'unspecified',
                    ]),
                    'created_at' => now(),
                ]);
            }
        } catch (\Throwable) {
            // Best-effort DB audit logging; primary Laravel log already written.
        }
    }

    /**
     * @return array<int, string>
     */
    private function decryptRecoveryHashes(User $user): array
    {
        if (empty($user->two_factor_recovery_codes)) {
            return [];
        }

        try {
            $decoded = json_decode(Crypt::decryptString((string) $user->two_factor_recovery_codes), true);
            return is_array($decoded) ? array_values(array_filter($decoded, 'is_string')) : [];
        } catch (\Throwable) {
            return [];
        }
    }

    private function challengeCacheKey(string $token): string
    {
        return '2fa:challenge:' . hash('sha256', trim($token));
    }

    private function base32Encode(string $binary): string
    {
        $bits = '';
        $len = strlen($binary);
        for ($i = 0; $i < $len; $i++) {
            $bits .= str_pad(decbin(ord($binary[$i])), 8, '0', STR_PAD_LEFT);
        }

        $output = '';
        $bitLen = strlen($bits);
        for ($i = 0; $i < $bitLen; $i += 5) {
            $chunk = substr($bits, $i, 5);
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $output .= self::BASE32_ALPHABET[bindec($chunk)];
        }

        return $output;
    }

    private function base32Decode(string $secret): string
    {
        $clean = strtoupper((string) preg_replace('/[^A-Z2-7]/i', '', $secret));
        if ($clean === '') {
            return '';
        }

        $bits = '';
        $len = strlen($clean);
        for ($i = 0; $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($pos === false) {
                return '';
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }

        $binary = '';
        $bitLen = strlen($bits);
        for ($i = 0; $i + 8 <= $bitLen; $i += 8) {
            $binary .= chr(bindec(substr($bits, $i, 8)));
        }

        return $binary;
    }
}
