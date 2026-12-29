<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;

class StockPermissionsSeeder extends Seeder
{
    /** Create the stock permissions used by the wholesale stock page. */
    public function run(): void
    {
        foreach (['view_stock', 'adjust_stock'] as $name) {
            Permission::firstOrCreate(
                ['name' => $name, 'guard_name' => 'web'],
                ['section' => 'catalog']
            );
        }
    }
}
