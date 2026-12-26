<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ManageTranslationsPermission
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        if (!$user) {
            return $this->deny(401);
        }
        if ($user->user_type === 'admin') {
            return $next($request);
        }

        $can = function (array $permissions) use ($user): bool {
            foreach ($permissions as $permission) {
                try {
                    if ($user->can($permission)) {
                        return true;
                    }
                } catch (\Throwable $e) {
                    return false;
                }
            }
            return false;
        };

        if ($can(['manage_languages'])) {
            return $next($request);
        }

        $map = [
            'products' => ['edit_products'],
            'categories' => ['manage_categories'],
            'pages' => ['manage_website_setup'],
            'top_banners' => ['manage_website_setup'],
            'homepage_sections' => ['manage_website_setup'],
            'homepage_config' => ['manage_website_setup'],
            'testimonials' => ['manage_website_setup'],
            'flash_deals' => ['manage_flash_deals'],
            'settings' => ['manage_website_setup', 'manage_general_settings'],
            'setting' => ['manage_website_setup', 'manage_general_settings'],
        ];

        if ($request->is('api/v1/admin/translations/content')) {
            if ($request->isMethod('GET')) {
                $section = (string) $request->query('section', 'all');
                if (isset($map[$section]) && $can($map[$section])) {
                    return $next($request);
                }
            } elseif ($request->isMethod('PUT')) {
                $id = $request->input('id');
                $section = is_string($id) ? explode(':', $id)[0] : '';
                if (isset($map[$section]) && $can($map[$section])) {
                    return $next($request);
                }
            }
        }

        if ($request->is('api/v1/admin/translations/drafts')) {
            $all = array_unique(array_merge(...array_values($map)));
            if ($can($all)) {
                return $next($request);
            }
        }

        return $this->deny(403);
    }

    private function deny(int $status)
    {
        return response()->json([
            'success' => false,
            'message' => translate($status === 401
                ? 'Unauthenticated. Please sign in to continue.'
                : 'You do not have permission for this action.'),
            'data' => null,
        ], $status);
    }
}
