# Phase 1 — Group G: Legacy Integration Independence & Demo Route Removal (Tasks 1.9 & 1.10)

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext`
- **Date:** 2 January 2027

## 1. Independent Foundation Facades (`App\Support\*`)
Created clean-room facades with zero coupling to `app/Http/Helpers.php`, `App\Utility\*`, `Aiz*`, or `CoreComponentRepository`:
- `app/Support/Settings.php`: Request-memoized, cache-backed `Settings::get()`, `string()`, `bool()`, `int()`, `float()`, `set()`, and `flush()`.
- `app/Support/MediaUrl.php`: Request-memoized `MediaUrl::forUpload()`, `forPath()`, `placeholder()`, and `flush()` with traversal rejection.
- `app/Support/Translator.php`: `Translator::get()` and `locale()` backed directly by `App\Services\Localization`.

## 2. Active `routes/web.php` Legacy Controller Replacements (Task 1.9)
Replaced all 6 active legacy controller endpoints in `routes/web.php` while preserving exact URIs, HTTP methods, and route names:

| Route URI & Name | Previous Legacy Action | Independent Replacement | Security / Reliability Improvements |
|---|---|---|---|
| `GET /aiz-uploader/download/{id}` (`download_attachment`) | `AizUploadController@attachment_download` | `Api\V1\MediaDownloadController@download` | `realpath()` confinement inside `public/uploads`, clean headless 404 (no missing Blade layout crash), `X-Content-Type-Options: nosniff` |
| `GET /social-login/redirect/{provider}` (`social.login`) | `Auth\LoginController@redirectToProvider` | `Api\V1\SocialAuthController@redirectToProvider` | Zero `CoreComponentRepository` / `Helpers.php` coupling; safe relative-only redirect validation |
| `GET /social-login/{provider}/callback` (`social.callback`) | `Auth\LoginController@handleProviderCallback` | `Api\V1\SocialAuthController@handleProviderCallback` | Rejects Admin/Staff/banned, requires provider email-verified claim for existing-account linking, explicit `user_type = customer`, session ID regeneration |
| `POST /apple-callback` | `Auth\LoginController@handleAppleCallback` | `Api\V1\SocialAuthController@handleAppleCallback` | Same Admin/Staff/banned + verified-email + session-regeneration guards |
| `GET /email/resend` (`verification.resend`) | `Auth\VerificationController@resend` | `Api\V1\EmailVerificationController@resend` | Throttled `6,1`, banned-user guard, headless JSON/frontend redirect |
| `GET /verification-confirmation/{code}` (`email.verification.confirmation`) | `Auth\VerificationController@verification_confirmation` | `Api\V1\EmailVerificationController@confirm` | Throttled `10,1`, fixes null-user crash on invalid code, clears `verification_code` (single-use), blocks banned users, never auto-logs in Admin/Staff bypassing 2FA |

Legacy controller files (`AizUploadController`, `Auth\LoginController`, `Auth\VerificationController`) were **not** globally deleted so gated legacy modules remain backward-compatible until later roadmap phases.

## 3. Demo Route Removal (Task 1.10)
Verified zero references across `app/`, `routes/`, and `frontend/src/`, then deleted ONLY the two approved demo routes:
- Removed `frontend/src/app/(admin)/admin/modal-demo/page.tsx` (`/admin/modal-demo`)
- Removed `frontend/src/app/(storefront)/3d-cards/page.tsx` (`/3d-cards`)
- Covered by `frontend/src/test/demo-routes-removed.test.ts` (Vitest) confirming removal while core admin/storefront routes remain intact.
