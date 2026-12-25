<?php

namespace App\Http\Middleware;

use Closure;

class HttpsProtocol
{
    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     */
    public function handle($request, Closure $next)
    {
        if (!$this->forceHttpsEnabled()) {
            return $next($request);
        }

        if (!$this->requestIsHttps($request)) {
            return redirect()->secure($request->getRequestUri());
        }

        return $next($request);
    }

    private function forceHttpsEnabled(): bool
    {
        $value = strtolower(trim((string) config('app.force_https', 'Off')));

        return in_array($value, ['on', '1', 'true', 'yes'], true);
    }

    private function requestIsHttps($request): bool
    {
        if ($request->secure()) {
            return true;
        }

        // Proxies may send "https" or "https,http" — trust the leftmost value.
        $forwarded = strtolower((string) $request->header('X-Forwarded-Proto', ''));
        if ($forwarded !== '') {
            $proto = trim(explode(',', $forwarded)[0]);
            if ($proto === 'https') {
                return true;
            }
        }

        return false;
    }
}
