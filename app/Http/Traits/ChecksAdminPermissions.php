<?php

namespace App\Http\Traits;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait ChecksAdminPermissions
{
    /**
     * Fail-closed RBAC guard for admin/staff API v1 endpoints.
     * Super Admins (`user_type === 'admin'` or `Super Admin` role) always pass.
     * Staff must hold at least one of the required permissions.
     */
    protected function denyIfCannot(Request $request, string|array $permissions): ?JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => translate('Authentication required.'),
            ], 401);
        }

        if ($user->user_type === 'admin' || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin'))) {
            return null;
        }

        $required = is_array($permissions) ? $permissions : [$permissions];
        foreach ($required as $perm) {
            if ($user->can($perm)) {
                return null;
            }
        }

        return response()->json([
            'success' => false,
            'message' => translate('You do not have permission to perform this action.'),
        ], 403);
    }
}
