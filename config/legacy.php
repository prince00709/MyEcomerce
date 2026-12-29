<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Legacy Route Isolation Switches (Phase 1 — Group A / R1)
    |--------------------------------------------------------------------------
    | Both flags default to true so existing deployments, mobile clients, and
    | legacy callbacks continue working identically unless explicitly disabled.
    |
    | Note: Always read via config('legacy.*') rather than env() directly so
    | `php artisan config:cache` and `php artisan route:cache` work reliably.
    |
    | Existing API Fallback Behavior (routes/api.php):
    | - With ENABLE_V2_MOBILE_API=true (default), routes/api.php registers the
    |   existing V2 Route::fallback, which may intercept unmatched /api/*
    |   requests under the `api` middleware group.
    | - With ENABLE_V2_MOBILE_API=false, Laravel handles unmatched API requests
    |   with its normal HTTP 404 response.
    |
    | Rollback: Set either flag back to `true` (or remove it from .env), then
    | run these two separate commands (Windows PowerShell 5.1 compatible):
    |   php artisan config:clear
    |   php artisan route:clear
    */

    'enable_v2_mobile_api' => filter_var(
        env('ENABLE_V2_MOBILE_API', true),
        FILTER_VALIDATE_BOOLEAN
    ),

    'enable_legacy_web_routes' => filter_var(
        env('ENABLE_LEGACY_WEB_ROUTES', true),
        FILTER_VALIDATE_BOOLEAN
    ),
];
