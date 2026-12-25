<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ApiV1RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$allowedTypes)
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => translate('Unauthenticated. Please sign in to continue.'),
                'data' => null,
            ], 401);
        }

        if ($user->banned) {
            return response()->json([
                'success' => false,
                'message' => translate('Your account has been suspended. Please contact support.'),
                'data' => null,
            ], 403);
        }

        if (!empty($allowedTypes) && !in_array($user->user_type, $allowedTypes, true)) {
            return response()->json([
                'success' => false,
                'message' => translate('You do not have permission to access this resource.'),
                'data' => null,
            ], 403);
        }

        return $next($request);
    }
}
