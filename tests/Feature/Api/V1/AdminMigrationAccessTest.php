<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class AdminMigrationAccessTest extends TestCase
{
    use DatabaseTransactions;

    public function test_database_migration_endpoints_are_admin_only(): void
    {
        $this->getJson('/api/v1/admin/system/migrations')
            ->assertStatus(401)
            ->assertJsonPath('success', false);

        $customer = User::where('user_type', 'customer')->first();
        if ($customer) {
            $this->actingAs($customer, 'sanctum')
                ->getJson('/api/v1/admin/system/migrations')
                ->assertStatus(403)
                ->assertJsonPath('success', false);
        }

        $staff = User::where('user_type', 'staff')->first();
        if ($staff) {
            $this->actingAs($staff, 'sanctum')
                ->getJson('/api/v1/admin/system/migrations')
                ->assertStatus(403)
                ->assertJsonPath('success', false)
                ->assertJsonPath('message', 'Database migration controls are restricted to administrators.');
        }
    }

    public function test_admin_can_read_migration_status_and_invalid_selection_is_rejected(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        if (!$admin) {
            $this->markTestSkipped('No admin user seeded in database.');
        }

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/system/migrations')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'summary' => ['total', 'ran', 'pending', 'skipped'],
                    'migrations',
                ],
            ]);

        $pending = collect($response->json('data.migrations'))
            ->where('status', 'pending')
            ->pluck('name')
            ->values();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/system/migrations/run', [
                'migrations' => ['2026_01_01_000000_not_a_real_migration'],
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        if ($pending->count() > 1) {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/admin/system/migrations/run', [
                    'migrations' => [$pending[1]],
                ])
                ->assertStatus(422)
                ->assertJsonPath('success', false)
                ->assertJsonPath('message', 'Select pending migrations in order, starting with the first pending migration.');
        }
    }
}
