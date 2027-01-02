<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Stateful Domains
    |--------------------------------------------------------------------------
    |
    | Requests from the following domains / hosts will receive stateful API
    | authentication cookies. Typically, these should include your local
    | and production domains which access your API via a frontend SPA.
    |
    */

    'stateful' => array_values(array_unique(array_filter(array_map('trim', explode(',', env(
        'SANCTUM_STATEFUL_DOMAINS',
        implode(',', array_filter(array_unique(array_merge(
            ['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3000', '127.0.0.1:8000', '::1'],
            array_map(function ($url) {
                $url = trim((string) $url);
                if ($url === '') {
                    return null;
                }
                $host = parse_url($url, PHP_URL_HOST);
                $port = parse_url($url, PHP_URL_PORT);
                if (!$host) {
                    return null;
                }
                return $port ? "{$host}:{$port}" : $host;
            }, array_merge(
                [env('APP_URL'), env('FRONTEND_URL')],
                explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))
            ))
        ))))
    )))))),

    /*
    |--------------------------------------------------------------------------
    | Sanctum Guards
    |--------------------------------------------------------------------------
    |
    | This array contains the authentication guards that will be checked when
    | Sanctum is trying to authenticate a request. If none of these guards
    | are able to authenticate the request, Sanctum will use the bearer
    | token that's present on an incoming request for authentication.
    |
    */

    'guard' => ['web'],

    /*
    |--------------------------------------------------------------------------
    | Expiration Minutes
    |--------------------------------------------------------------------------
    |
    | This value controls the number of minutes until an issued token will be
    | considered expired. Finite token expiration is enforced by default
    | (1440 minutes = 24 hours). Non-positive values safely fall back to 1440.
    | This does not alter first-party cookie session lifetimes.
    |
    */

    'expiration' => (int) env('SANCTUM_TOKEN_EXPIRATION', 1440) > 0
        ? (int) env('SANCTUM_TOKEN_EXPIRATION', 1440)
        : 1440,

    /*
    |--------------------------------------------------------------------------
    | Sanctum Middleware
    |--------------------------------------------------------------------------
    |
    | When authenticating your first-party SPA with Sanctum you may need to
    | customize some of the middleware Sanctum uses while processing the
    | request. You may change the middleware listed below as required.
    |
    */

    'middleware' => [
        'verify_csrf_token' => App\Http\Middleware\VerifyCsrfToken::class,
        'encrypt_cookies' => App\Http\Middleware\EncryptCookies::class,
    ],

];
