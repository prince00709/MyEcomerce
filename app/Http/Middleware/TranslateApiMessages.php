<?php

namespace App\Http\Middleware;

use App\Services\BackendMessages;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\JsonResponse;

class TranslateApiMessages
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->is('api/*')) {
            return $next($request);
        }

        // Set the locale before route middleware so early errors and validation
        // failures are generated in the requested language.
        if ($request->is('api/v1/*')) {
            app()->setLocale(BackendMessages::requestLocale($request));
        }

        $response = $next($request);

        if ($response instanceof JsonResponse) {
            BackendMessages::translateResponse($response);
        }

        return $response;
    }
}
