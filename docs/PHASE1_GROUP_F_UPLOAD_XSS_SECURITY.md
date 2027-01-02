# Phase 1 — Group F: Upload & XSS Security (Task 1.8)

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext`
- **Date:** 2 January 2027

## 1. Upload Validation & Magic-Byte Inspection (`app/Services/UploadSecurityService.php`)
- Replaced client-MIME-only checks with centralized server-side validation:
  - Strict extension allowlist (`jpg`, `jpeg`, `png`, `webp`, `gif`, `pdf`, `csv`, `xlsx`, `mp4`, `webm`, `mov`, `avi`; optional sanitized `svg` only on legacy endpoints).
  - Explicit executable/script denylist (`php`, `phtml`, `phar`, `exe`, `sh`, `js`, `html`, `swf`, `xml`, `htaccess`, etc.) + double-extension guard (rejects `shell.php.png`).
  - Server-side `finfo` MIME detection + binary magic-byte header verification (`FF D8 FF`, `89 50 4E 47`, `GIF87a/89a`, `RIFF..WEBP`, `%PDF-`, `PK\x03\x04`, `ftyp`, `1A 45 DF A3`, `RIFF..AVI `, plain-text CSV).
  - Rejects `MZ` (PE), `\x7FELF`, `#!`, and `<?php` / `<?=` signatures.
  - Filename normalization (`normalizeBaseName`) stripping traversal sequences, null bytes, and control characters.
  - `resolveSafePublicUploadPath()` confines deletion and attachment downloads strictly within `realpath(public_path('uploads'))`.
- Applied to `Api\V1\UploadController`, legacy `AizUploadController`, `Api\V2\AizUploadController`, and `AdminExtendedController::resolveBlogBannerId()`.

## 2. Independent Clean-Room SVG Sanitizer (`app/Services/SvgSanitizer.php`)
- Replaces GPL-2.0 `enshrined/svg-sanitize` in all application code (`AizUploadController` now has zero references to `enshrined\svgSanitize\Sanitizer`).
- Built on PHP's standard `DOMDocument` (`LIBXML_NONET`) with:
  - Rejection of `<!DOCTYPE` / `<!ENTITY` (XXE/Billion Laughs) and `<?php` tags.
  - Strict SVG element & presentation attribute allowlist.
  - Stripping of `<script>`, `<foreignObject>`, `<iframe>`, `<animate*>`, `<style>`, `<a>`, `<image>`, all `on*` handlers, and non-`#fragment` `href`/`xlink:href`/`url()` references.
- `Api\V1\UploadController` maintains a strict non-SVG policy (`422`), while legacy upload endpoints sanitize SVGs via `App\Services\SvgSanitizer`.

## 3. CMS & Rich-Text XSS Protection (`app/Services/CmsHtmlSanitizer.php`)
- Hardened `CmsHtmlSanitizer::clean()` to also strip `<svg>`, `<math>`, `<template>`, and `<noscript>` container payloads (blocking mXSS and SVG-in-HTML vectors).
- Enforced `CmsHtmlSanitizer::clean()` on all previously unsanitized HTML write endpoints:
  - `AdminCatalogController::storeProduct()` (`description`)
  - `AdminExtendedController::updateProduct()`, `updatePage()`, `storeBlog()`, `updateBlog()` (`description`, `content`, plus `strip_tags` on `short_description`)
  - `AdminSettingsController::storePage()` (`content`)
  - `SellerController::storeProduct()` (`description`)

## 4. HTTP Security Headers (`app/Http/Middleware/SecurityHeaders.php` & `frontend/next.config.ts`)
- Registered `SecurityHeaders` globally in `app/Http/Kernel.php`:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy`: `default-src 'none'; frame-ancestors 'none'` on API/JSON responses; balanced CSP on web responses with documented exceptions for Stripe (`js.stripe.com`, `hooks.stripe.com`), PayPal (`www.paypal.com`, `www.sandbox.paypal.com`), SSLCommerz (`sandbox.sslcommerz.com`, `securepay.sslcommerz.com`), Google reCAPTCHA (`www.google.com`, `www.gstatic.com`), Google Fonts, and `'unsafe-inline'` for legacy Blade/PDF templates.
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` on HTTPS requests.
  - `Cache-Control: no-store, private` on `/api/v1/auth/*` and `/invoice/*`.
- Added matching defensive headers in `frontend/next.config.ts` (`headers()`).
