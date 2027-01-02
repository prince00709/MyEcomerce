<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * Legacy compatibility seeder.
 * Automotive/vehicle catalog seeding was removed in Phase 2; delegates to GeneralMarketplaceRefreshSeeder.
 */
class PartsHubSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            GeneralMarketplaceRefreshSeeder::class,
        ]);
    }
}
