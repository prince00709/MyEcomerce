<?php

namespace App\Http\Middleware;

use Closure;
use Auth;
use Illuminate\Contracts\Foundation\Application;

class CheckForMaintenanceMode
{
    /**
     * The application implementation.
     *
     * @var \Illuminate\Contracts\Foundation\Application
     */
    protected $app;

    /**
     * The URIs that should be reachable while maintenance mode is enabled.
     *
     * @var array
     */
    protected $except = [
        '/admin*', '/login', '/logout', '/subcategories*', '/subsubcategories*', '/home_categories*', '/aiz-uploader*'
    ];

    /**
     * Create a new middleware instance.
     *
     * @param  \Illuminate\Contracts\Foundation\Application  $app
     * @return void
     */
    public function __construct(Application $app)
    {
        $this->app = $app;
    }

    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     *
     * @throws \Symfony\Component\HttpKernel\Exception\HttpException
     */
    public function handle($request, Closure $next)
    {
        $maintenance = $this->app->isDownForMaintenance();

        // Maintenance mode can also be enabled from the admin General Configuration tab.
        if (!$maintenance && function_exists('get_setting')) {
            try {
                $maintenance = (string) get_setting('maintenance_mode', '0') === '1';
            } catch (\Throwable $e) {
                $maintenance = false;
            }
        }

        if (!$maintenance) {
            return $next($request);
        }

        $user = Auth::user();
        $isAdmin = $user && in_array($user->user_type, ['admin', 'staff'], true);

        if ($isAdmin || $this->inExceptArray($request)) {
            return $next($request);
        }

        // Keep login and admin endpoints reachable so staff can sign in and switch maintenance off.
        if (
            $request->is('api/v1/auth/*') ||
            $request->is('api/v1/admin/*') ||
            $request->is('api/v1/payments/callback/*') ||
            $request->is('login') ||
            $request->is('social-login/*')
        ) {
            return $next($request);
        }

        if ($request->is('api/*')) {
            return response()->json([
                'success' => false,
                'result' => false,
                'status' => 'maintenance',
                'message' => translate('We are Under Maintenance')
            ], 503);
        }

        return abort(503);
    }

    /**
     * Determine if the request has a URI that should be accessible in maintenance mode.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return bool
     */
    protected function inExceptArray($request)
    {
        foreach ($this->except as $except) {
            if ($except !== '/') {
                $except = trim($except, '/');
            }

            if ($request->fullUrlIs($except) || $request->is($except)) {
                return true;
            }
        }

        return false;
    }
}
