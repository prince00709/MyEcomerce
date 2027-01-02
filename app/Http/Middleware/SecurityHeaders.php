<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Adds defensive HTTP security headers without breaking checkout gateways,
 * social OAuth redirects, Next.js SPA fetches, or authenticated PDF/file downloads.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff', false);
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN', false);
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin', false);
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()', false);

        if (!$response->headers->has('Content-Security-Policy')) {
            if ($request->is('api/*') || str_contains((string) $response->headers->get('Content-Type', ''), 'application/json')) {
                $response->headers->set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
            } else {
                $response->headers->set(
                    'Content-Security-Policy',
                    "default-src 'self'; "
                    . "img-src 'self' data: https:; "
                    . "script-src 'self' 'unsafe-inline' https://js.stripe.com https://www.paypal.com https://www.google.com https://www.gstatic.com; "
                    . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                    . "font-src 'self' data: https://fonts.gstatic.com; "
                    . "connect-src 'self' https:; "
                    . "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://www.paypal.com https://www.sandbox.paypal.com https://sandbox.sslcommerz.com https://securepay.sslcommerz.com https://www.google.com; "
                    . "frame-ancestors 'self'"
                );
            }
        }

        if ($request->isSecure() && !$response->headers->has('Strict-Transport-Security')) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        if (($request->is('api/v1/auth/*') || $request->is('invoice/*')) && !$response->headers->hasCacheControlDirective('no-store')) {
            $response->headers->set('Cache-Control', 'no-store, private');
        }

        return $response;
    }
}
