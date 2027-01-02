# Phase 1 — Group D: Sanctum Token Lifecycle & Admin/Staff Two-Factor Authentication

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ baseline `d8c16f3b73891c7b51f6eb380b2dfa9199208d99`)
- **Date:** 2 January 2027
- **Scope:**
  - **Task 1.5:** Sanctum Token Lifecycle Security (finite `SANCTUM_TOKEN_EXPIRATION`, revocation on logout/password change/reset/ban/deletion, self-service ownership-scoped token management, authentication rate limiting, V2 mobile compatibility).
  - **Task 1.6:** Admin/Staff TOTP Two-Factor Authentication (encrypted RFC 6238 TOTP secrets, offline SVG QR enrollment, single-use encrypted hashed recovery codes, replay prevention, lockout & rate limiting, challenge-gated login without incomplete sessions, `php artisan admin:2fa-reset {email}` CLI recovery command, and Next.js login + `/admin/security` UI).

---

## 1. Task 1.5 — Sanctum Token Lifecycle Security

### Configuration & Expiration
- `config/sanctum.php`: replaced `'expiration' => null` with finite `SANCTUM_TOKEN_EXPIRATION` (default `1440` minutes = 24 hours; non-positive/empty values safely fall back to `1440`).
- `.env.example`: documented `SANCTUM_TOKEN_EXPIRATION=1440` (zero real secrets added).
- `app/Services/TokenLifecycleService.php`: central token service ensuring:
  - `issueToken()` sets an explicit `expires_at` timestamp on every issued `PersonalAccessToken`.
  - `isTokenExpired()` enforces both explicit `expires_at` and global `created_at + expirationMinutes()` fallback (covering legacy tokens created before this change).
  - `revokeCurrentToken()`, `revokeAllTokens()`, `revokeTokensOnPasswordChange()`, `revokeTokenForUser()`, and `listTokensForUser()` provide consistent, ownership-scoped lifecycle management.

### Automatic & Explicit Revocation Paths
- **Logout:** `Api\V1\AuthController::logout()` revokes the current `PersonalAccessToken` (if Bearer auth) and invalidates the web session (if stateful cookie auth). `Api\V2\AuthController::logout()` safely delegates to `TokenLifecycleService::revokeCurrentToken()`.
- **Password Change & Reset:** `User::booted()` model observer revokes other tokens when a user changes their own password with an active `PersonalAccessToken`, and revokes **all** tokens on password reset (`AuthController::resetPassword()`, `Api\V2\PasswordResetController::confirmReset()`, or admin-initiated password resets).
- **Ban / Suspension:** `User::booted()` immediately revokes **all** active Sanctum tokens whenever `banned` transitions to truthy (covering `AdminOperationsController::toggleCustomerBan`, `AdminSellerController::toggleBan`, `AdminSellerController::bulkAction`, and any other Eloquent ban path). `AuthController::me()` and `Api\V2\AuthController::getUserInfoByAccessToken()` also enforce banned-user rejection and token cleanup.
- **Account Deletion:** `Api\V2\AuthController::account_deletion()` revokes **all** tokens (previously only revoked current token).
- **Orphan Token Fix (Mobile V2):** Removed leaked orphan `$user->createToken('tokens')` calls in `Api\V2\AuthController::signup()` and `signupGuest()`; `loginSuccess()` now issues a single finite-expiry token and populates ISO-8601 `expires_at` while preserving the exact V2 response contract.

### Self-Service Token Management (API V1)
- `GET /api/v1/auth/tokens` — lists only `$request->user()`'s token metadata (never token hashes).
- `POST /api/v1/auth/tokens` — requires `current_password`, issues a finite-expiry token (plaintext returned once).
- `DELETE /api/v1/auth/tokens/{tokenId}` — strictly scoped to `$request->user()->tokens()`; returns `404` for nonexistent or cross-user token IDs.
- `DELETE /api/v1/auth/tokens` — revokes all other tokens belonging to `$request->user()`.

### Named Authentication Rate Limiters (`app/Providers/RouteServiceProvider.php`)
- `auth-login`: 10/min per identifier+IP and 30/min per IP (applied to V1 `/auth/login` and V2 `/v2/auth/login`, `/v2/auth/signup`, `/v2/auth/social-login`).
- `auth-password`: 6/min per identifier+IP and 15/min per IP (applied to V1 `/auth/forgot-password`, `/auth/reset-password` and V2 password reset endpoints).
- `auth-tokens`: 20/min per user/IP (applied to `/api/v1/auth/tokens*` and `/api/v2/auth/info`).
- `two-factor-verify`: 6/min per challenge/user+IP and 20/min per IP (applied to all 2FA verification endpoints).

---

## 2. Task 1.6 — Admin/Staff Two-Factor Authentication

### Additive Schema Migration
- `database/migrations/2027_01_02_000001_add_two_factor_columns_to_users_table.php`
  - Adds nullable `two_factor_secret` (`TEXT`), `two_factor_recovery_codes` (`TEXT`), and `two_factor_confirmed_at` (`TIMESTAMP`) to `users` using idempotent `Schema::hasColumn()` guards.
  - Applied and verified exclusively on `db_ecommerce_test` (live `db_ecommerce` untouched).
- `User::$hidden` explicitly hides `two_factor_secret` and `two_factor_recovery_codes` from all array/JSON serialization.

### Cryptography, Replay Prevention & Lockout (`app/Services/TwoFactorAuthService.php`)
- Pure-PHP RFC 6238 TOTP (SHA-1, 6 digits, 30-second step, ±1 drift window) + RFC 4648 Base32 (`random_bytes(20)` 160-bit secret) with constant-time `hash_equals()`.
- Zero new Composer or npm dependencies; offline SVG QR codes generated via already-installed `simplesoftwareio/simple-qrcode` (`^4.2`) and rendered via `data:image/svg+xml` `<img src>` (no `dangerouslySetInnerHTML`).
- TOTP secrets encrypted at rest with `Crypt::encryptString()`.
- Recovery codes: 8 single-use `XXXX-XXXX-XXXX` codes (`random_int` over unambiguous 32-char alphabet, ~60 bits entropy each); stored as `Hash::make()` hashes inside an encrypted JSON blob, verified and removed atomically under `DB::transaction()` + `lockForUpdate()`. Shown once only on confirm/regeneration.
- **TOTP Replay Guard:** Each accepted 30-second time slice is claimed via `Cache::add("2fa:used_slice:{$user->id}:{$slice}", 1, 120s)`, rejecting same-window replay attempts.
- **Lockout:** 5 consecutive failed verification attempts trigger a 15-minute lockout (`HTTP 429`) and invalidate active login challenges.

### Login Challenge Enforcement & Self-Service API (`app/Http/Controllers/Api/V1/TwoFactorController.php`)
- When an `admin` or `staff` account with confirmed 2FA submits valid credentials to `POST /api/v1/auth/login`, **no session or token is created**; a single-use 5-minute `challenge_token` (stored SHA-256-hashed in Cache) is returned (`requires_two_factor: true`).
- `POST /api/v1/auth/two-factor/challenge` verifies TOTP or recovery code, re-checks `!$user->banned` and role eligibility, consumes the challenge atomically, logs in the user, and regenerates the session ID (preventing session fixation).
- Customer and Seller logins are unaffected; Admin/Staff without 2FA enabled continue signing in normally.
- **Social Login 2FA-Bypass Guard (`app/Http/Controllers/Auth/LoginController.php`):** Social OAuth callbacks (`handleProviderCallback`, `handleAppleCallback`) explicitly reject `admin`, `staff`, and `banned` accounts so social sign-in can never bypass Admin/Staff password + 2FA authentication.
- Authenticated self-service routes (`auth:sanctum` + `api_v1_role:admin,staff`, strictly acting on `$request->user()` with no cross-user ID parameter):
  - `GET /api/v1/auth/two-factor/status`
  - `POST /api/v1/auth/two-factor/setup` (requires `current_password`)
  - `POST /api/v1/auth/two-factor/confirm` (verifies initial TOTP code, returns 8 recovery codes once)
  - `POST /api/v1/auth/two-factor/recovery-codes` (requires `current_password` + valid TOTP code)
  - `POST /api/v1/auth/two-factor/disable` (requires `current_password` + valid TOTP or recovery code; revokes other Sanctum tokens)

### Administrative CLI Recovery (`app/Console/Commands/AdminResetTwoFactorCommand.php`)
- Command: `php artisan admin:2fa-reset {email} {--reason=}`
- Rejects invalid emails, missing accounts, ambiguous matches, and non-admin/non-staff accounts (`exit 1`).
- Displays safe account metadata only (never displays secrets or recovery codes).
- Requires explicit interactive confirmation (`$this->confirm(..., false)`).
- Clears 2FA columns, revokes all active Sanctum tokens for the account, and records an audit entry in Laravel logs + `module_logs` (without secrets).

### Frontend Interfaces
- `frontend/src/app/(auth)/login/page.tsx`: handles `requires_two_factor: true` with Authenticator Code / Recovery Code toggle, challenge expiry handling, throttle/error messages, and back-to-sign-in reset (challenge token kept strictly in memory).
- `frontend/src/app/(admin)/admin/security/page.tsx`: Admin/Staff Account Security & 2FA console (QR enrollment, manual key copy, initial verification, one-time recovery code copy/download, regeneration, disable with SweetAlert2 confirmation, and Sanctum API token management with required TOTP step-up when 2FA is active).
- `frontend/src/components/admin/shell/PortalUserMenu.tsx`: added **Security & 2FA** shortcut link for Admin/Staff users.

---

## 3. Post-Audit Security Remediations

Following the independent read-only security re-audit of Group D, four findings were remediated and locked down with automated regression tests:

1. **HIGH-1 & Pre-Commit Hardening (NEW-MEDIUM-1, NEW-LOW-1) — V2 Social Login Identity & Email Verification (`app/Http/Controllers/Api/V2/AuthController.php`):**
   - `socialLogin()` requires a non-empty provider user ID from Socialite (`$social_user_details->id`) and returns HTTP `401` if missing — never falling back to untrusted client-supplied `$request->provider`.
   - Rejects `admin`, `staff`, and `banned` accounts with HTTP `403` in **both** the `provider_id` branch and the case-insensitive `LOWER(email)` branch before any account field (`provider_id`, `access_token`) is mutated or any Sanctum token is minted.
   - Before linking an existing customer or seller account by email, requires an explicit email-verification claim (`email_verified`, `verified_email`, or `verified` strictly equal to `true` / `'true'` / `1` / `'1'`) from the OAuth provider's raw profile payload (`$social_user_details->user`); never trusts client-supplied request flags. Providers that do not reliably expose an email-verification claim (such as Facebook Graph `/me` or Twitter OAuth 1.0a) fail safely with HTTP `403` for existing-account email linking while keeping already-linked `provider_id` logins and new customer registrations intact.
   - Newly created social-login users explicitly receive `user_type = 'customer'`.
2. **MEDIUM-1 & NEW-LOW-2 — Impersonation Restore Ban Check, Session Regeneration & Stateless Guard (`app/Http/Controllers/Api/V1/AuthController.php`):**
   - `stopImpersonation()` safely returns HTTP `403` when invoked without an active session (e.g., stateless Bearer client) instead of throwing HTTP `500`.
   - Re-checks that the original `admin`/`staff` account still exists and is not `banned`. If missing or banned, all Sanctum tokens for that account are revoked, the web guard is logged out, the session is invalidated and CSRF token regenerated, and HTTP `403` is returned.
   - Successful restoration regenerates the session ID (`$request->session()->regenerate()`) to prevent session fixation.
3. **MEDIUM-2 — 2FA Step-Up for Token Creation & Banned Session Guard (`app/Http/Controllers/Api/V1/AuthController.php`, `frontend/src/app/(admin)/admin/security/page.tsx`):**
   - `POST /api/v1/auth/tokens` (`createToken`) now requires a valid, non-replayed 6-digit TOTP `code` in addition to `current_password` whenever the authenticated user has confirmed 2FA enabled, with 5-failure / 15-minute lockout (`HTTP 429`). Non-2FA accounts preserve password-only token issuance.
   - `GET /api/v1/auth/me`, `GET /api/v1/auth/tokens`, `POST /api/v1/auth/tokens`, `DELETE /api/v1/auth/tokens`, and `DELETE /api/v1/auth/tokens/{tokenId}` now enforce a shared `rejectIfBanned()` guard that revokes tokens, invalidates cookie-authenticated sessions, and returns HTTP `403`.
   - The `/admin/security` token issuance form displays and requires the 6-digit TOTP input when `status.enabled === true`.
4. **LOW-1 & NEW-LOW-3 — Consistent 2FA Ban & Lockout Policy (`app/Http/Controllers/Api/V1/TwoFactorController.php`):**
   - `GET /api/v1/auth/two-factor/status` rejects banned accounts with HTTP `403`, matching all other 2FA endpoints.
   - `setup()`, `confirm()`, `regenerateRecoveryCodes()`, `disable()`, and `challenge()` all consistently enforce the shared `TwoFactorAuthService` 5-failure / 15-minute lockout policy and return HTTP `429` immediately upon the 5th failed attempt.

---

## 4. Remaining Operational Notes
1. **Production DB Migration Pending Approval:** `2027_01_02_000001_add_two_factor_columns_to_users_table.php` has been run ONLY on `db_ecommerce_test`. Before enabling 2FA in production/local `db_ecommerce`, run `php artisan migrate --path=database/migrations/2027_01_02_000001_add_two_factor_columns_to_users_table.php` after explicit approval.
2. **Optional vs Mandatory 2FA:** 2FA is opt-in per Admin/Staff account during Phase 1 so existing accounts and automated workflows are not locked out; global mandatory enforcement can be enabled once all administrators enroll.
3. **Cache Driver Dependency:** TOTP replay protection and 5-minute login challenges use Laravel's configured cache store (`file` locally, `redis` in production). Multi-node deployments should use shared Redis cache so challenges and replay keys work across nodes.
