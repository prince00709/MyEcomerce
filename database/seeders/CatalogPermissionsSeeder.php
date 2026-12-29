<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class CatalogPermissionsSeeder extends Seeder
{
    public const PERMISSIONS = [
        'view_products',
        'edit_products',
        'delete_products',
        'manage_categories',
        'manage_category_discounts',
        'manage_brands',
        'manage_attributes',
        'manage_wholesale_products',
        'bulk_import_export_products',
        'manage_meta_catalog',
        'view_stock',
        'adjust_stock',
    ];

    /**
     * Seed catalog permissions idempotently and ensure Super Admin always holds them
     * before RBAC checks are enforced on catalog endpoints.
     */
    public function run(): void
    {
        if (!Schema::hasTable('permissions') || !Schema::hasTable('roles')) {
            return;
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $created = [];
        foreach (self::PERMISSIONS as $name) {
            $perm = Permission::firstOrCreate(
                ['name' => $name, 'guard_name' => 'web'],
                ['section' => 'catalog']
            );
            $created[] = $perm;
        }

        $superAdmin = Role::whereRaw('LOWER(name) = ?', ['super admin'])->first();
        if ($superAdmin) {
            $superAdmin->givePermissionTo($created);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
