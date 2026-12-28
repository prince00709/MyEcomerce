<?php

namespace App\Http\Middleware;

use App\Services\ModuleManager;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckModuleEnabled
{
    /**
     * Ensure all specified module keys are active before allowing the request.
     * Supports emergency rollback via MODULE_ENFORCEMENT_ENABLED=false.
     */
    public function handle(Request $request, Closure $next, string ...$moduleKeys): Response
    {
        if (!filter_var(env('MODULE_ENFORCEMENT_ENABLED', true), FILTER_VALIDATE_BOOLEAN)) {
            return $next($request);
        }

        foreach ($moduleKeys as $key) {
            $trimmed = trim($key);
            if ($trimmed === '') {
                continue;
            }
            if (!ModuleManager::isEnabled($trimmed)) {
                return response()->json([
                    'success' => false,
                    'code' => 'MODULE_DISABLED',
                    'module' => $trimmed,
                    'message' => "The '{$trimmed}' module is currently disabled.",
                ], 403);
            }
        }

        return $next($request);
    }
}
