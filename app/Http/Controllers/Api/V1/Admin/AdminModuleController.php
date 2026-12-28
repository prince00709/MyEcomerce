<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Services\ModuleManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminModuleController extends Controller
{
    use ApiResponseTrait;

    public function index()
    {
        $items = ModuleManager::all();
        $enabledMap = ModuleManager::enabledMap();

        $parents = [];
        $childrenByParent = [];

        foreach ($items as $item) {
            $item['effective_enabled'] = (bool) ($enabledMap[$item['key']] ?? $item['activated']);
            if ($item['parent_key']) {
                $childrenByParent[$item['parent_key']][] = $item;
            } else {
                $parents[] = $item;
            }
        }

        $tree = array_map(function ($p) use ($childrenByParent) {
            $p['children'] = $childrenByParent[$p['key']] ?? [];
            return $p;
        }, $parents);

        $summary = [
            'total' => count($items),
            'active' => count(array_filter($items, fn ($m) => (bool) ($enabledMap[$m['key']] ?? false))),
            'core' => count(array_filter($items, fn ($m) => $m['group_key'] === 'core')),
            'commerce' => count(array_filter($items, fn ($m) => $m['group_key'] === 'commerce')),
            'operations' => count(array_filter($items, fn ($m) => $m['group_key'] === 'operations')),
            'growth' => count(array_filter($items, fn ($m) => $m['group_key'] === 'growth')),
            'custom' => count(array_filter($items, fn ($m) => ($m['type'] ?? 'builtin') === 'custom')),
        ];

        return $this->successResponse([
            'tree' => array_values($tree),
            'flat' => $items,
            'enabled_map' => $enabledMap,
            'summary' => $summary,
        ]);
    }

    public function store(Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can add modules.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'name_ar' => ['nullable', 'string', 'max:120'],
            'key' => ['nullable', 'string', 'max:80'],
            'parent_key' => ['nullable', 'string', 'max:80'],
            'group_key' => ['nullable', 'string', 'in:commerce,operations,growth,custom'],
            'description' => ['nullable', 'string', 'max:500'],
            'icon' => ['nullable', 'string', 'max:40'],
            'settings_route' => ['nullable', 'string', 'max:200'],
            'dependencies' => ['nullable', 'array'],
            'dependencies.*' => ['string', 'max:80'],
            'activated' => ['nullable', 'boolean'],
        ]);

        $result = ModuleManager::createCustom($validated, $request->user());
        if (!$result['success']) {
            return $this->errorResponse($result['message'] ?? 'Unable to create module.', 422);
        }

        return $this->successResponse($result, 'Custom module created.', 201);
    }

    public function update(string $key, Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can edit modules.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'name_ar' => ['nullable', 'string', 'max:120'],
            'group_key' => ['nullable', 'string', 'in:commerce,operations,growth,custom'],
            'description' => ['nullable', 'string', 'max:500'],
            'icon' => ['nullable', 'string', 'max:40'],
            'settings_route' => ['nullable', 'string', 'max:200'],
            'dependencies' => ['nullable', 'array'],
            'dependencies.*' => ['string', 'max:80'],
        ]);

        $result = ModuleManager::updateCustom($key, $validated, $request->user());
        if (!$result['success']) {
            return $this->errorResponse($result['message'] ?? 'Unable to update module.', 422);
        }

        return $this->successResponse($result, 'Custom module updated.');
    }

    public function destroy(string $key, Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can delete modules.');

        $result = ModuleManager::deleteCustom($key, $request->user());
        if (!$result['success']) {
            return $this->errorResponse($result['message'] ?? 'Unable to delete module.', 422);
        }

        return $this->successResponse($result, 'Custom module deleted.');
    }

    public function preview(string $key, Request $request)
    {
        $validated = $request->validate([
            'target' => ['required', 'boolean'],
        ]);

        $preview = ModuleManager::previewToggle($key, (bool) $validated['target']);
        return $this->successResponse($preview);
    }

    public function toggle(string $key, Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can toggle platform modules.');

        $validated = $request->validate([
            'target' => ['required', 'boolean'],
        ]);

        $result = ModuleManager::toggle($key, (bool) $validated['target'], $request->user());
        if (!$result['success']) {
            return $this->errorResponse($result['message'] ?? 'Unable to toggle module.', 422, $result);
        }

        return $this->successResponse($result, $validated['target'] ? 'Module enabled.' : 'Module disabled.');
    }

    public function logs()
    {
        if (!Schema::hasTable('module_logs')) {
            return $this->successResponse([]);
        }

        $logs = DB::table('module_logs')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn ($l) => [
                'id' => (int) $l->id,
                'module_key' => (string) $l->module_key,
                'action' => (string) $l->action,
                'user_name' => (string) ($l->user_name ?: 'System'),
                'details' => is_string($l->details) ? json_decode($l->details, true) : $l->details,
                'created_at' => (string) $l->created_at,
            ]);

        return $this->successResponse($logs);
    }
}
