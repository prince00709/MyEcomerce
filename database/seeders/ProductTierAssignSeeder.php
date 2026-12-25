<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ProductTierAssignSeeder extends Seeder
{
    public function run(): void
    {
        if (!Schema::hasColumn('products', 'part_type')) {
            $this->command?->warn('products.part_type column does not exist.');
            return;
        }

        $tiers = ['Official', 'Premium', 'Best Value'];
        $ids = DB::table('products')->orderBy('id')->pluck('id');

        foreach ($ids as $index => $id) {
            DB::table('products')
                ->where('id', $id)
                ->update(['part_type' => $tiers[$index % 3]]);
        }

        Cache::flush();
        $this->command?->info('Assigned Official / Premium / Best Value tiers to ' . count($ids) . ' products.');
    }
}
