<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class StaffPermissionsTest extends TestCase
{
    use DatabaseTransactions;

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function superAdminRole(): Role
    {
        return Role::whereRaw('LOWER(name) = ?', ['super admin'])->firstOrFail();
    }

    public function test_super_admin_role_always_lists_every_permission_first(): void
    {
        $admin = $this->admin();

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/staff')
            ->assertOk()
            ->assertJsonPath('success', true);

        $data = $response->json('data');
        $roles = collect($data['roles']);
        $super = $roles->firstWhere('name', 'Super Admin');

        $this->assertNotEmpty($data['permissions']);
        $this->assertNotNull($super);
        $this->assertSame('Super Admin', $roles->first()['name']);
        $this->assertTrue($super['is_super_admin']);
        $this->assertEqualsCanonicalizing($data['permissions'], $super['permissions']);

        // Even if the stored role permissions are stripped, the API still reports all permissions.
        $this->superAdminRole()->syncPermissions([]);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/staff')
            ->assertOk();

        $super = collect($response->json('data.roles'))->firstWhere('name', 'Super Admin');
        $this->assertTrue($super['is_super_admin']);
        $this->assertEqualsCanonicalizing($response->json('data.permissions'), $super['permissions']);

        // Super Admin keeps every ability through the Gate.
        $this->assertTrue($admin->fresh()->can('manage_staff'));
        $this->assertTrue($admin->fresh()->can('view_dashboard'));
    }

    public function test_super_admin_user_resource_always_has_all_permissions(): void
    {
        $admin = $this->admin();
        $this->superAdminRole()->syncPermissions([]);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.is_super_admin', true);

        $this->assertNotEmpty($response->json('data.permissions'));
        $this->assertContains('manage_staff', $response->json('data.permissions'));
        $this->assertContains('view_dashboard', $response->json('data.permissions'));
    }

    public function test_super_admin_role_cannot_be_updated_renamed_or_deleted(): void
    {
        $admin = $this->admin();
        $role = $this->superAdminRole();
        $before = $role->permissions()->pluck('name')->sort()->values()->all();

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/roles/' . $role->id, ['name' => 'Boss', 'permissions' => []])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $role->refresh();
        $this->assertSame('Super Admin', $role->name);
        $this->assertSame($before, $role->permissions()->pluck('name')->sort()->values()->all());

        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/roles/' . $role->id)
            ->assertStatus(422);

        $this->assertDatabaseHas('roles', ['id' => $role->id, 'name' => 'Super Admin']);

        // Reserved name cannot be created again.
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/roles', ['name' => 'super admin', 'permissions' => []])
            ->assertStatus(422);
    }

    public function test_custom_role_create_and_permission_updates(): void
    {
        $admin = $this->admin();
        $name = 'Warehouse ' . bin2hex(random_bytes(3));

        $create = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/roles', ['name' => $name, 'permissions' => []])
            ->assertStatus(201);

        $roleId = $create->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/roles/' . $roleId, [
                'name' => $name,
                'permissions' => ['view_dashboard', 'view_all_orders'],
            ])
            ->assertOk();

        $roles = collect(
            $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/staff')->json('data.roles')
        );
        $role = $roles->firstWhere('id', $roleId);

        $this->assertNotNull($role);
        $this->assertFalse($role['is_super_admin']);
        $this->assertEqualsCanonicalizing(['view_dashboard', 'view_all_orders'], $role['permissions']);
    }

    public function test_staff_crud_and_role_assignment_rules(): void
    {
        $admin = $this->admin();
        $superId = $this->superAdminRole()->id;

        $role = Role::create(['name' => 'Support ' . bin2hex(random_bytes(3)), 'guard_name' => 'web']);
        $role->syncPermissions(['view_dashboard']);

        // Super Admin role cannot be assigned to a staff account.
        $badEmail = 'bad-' . bin2hex(random_bytes(4)) . '@example.com';
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/staff', [
                'name' => 'Bad Staff',
                'email' => $badEmail,
                'password' => 'Secret123',
                'role_id' => $superId,
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);
        $this->assertDatabaseMissing('users', ['email' => $badEmail]);

        // Create staff with a custom role.
        $email = 'staff-' . bin2hex(random_bytes(4)) . '@example.com';
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/staff', [
                'name' => 'Test Staff',
                'email' => $email,
                'phone' => '01700000000',
                'password' => 'Secret123',
                'role_id' => $role->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('success', true);

        $staffUser = User::where('email', $email)->firstOrFail();
        $this->assertSame('staff', $staffUser->user_type);
        $this->assertTrue($staffUser->hasRole($role->name));
        $this->assertDatabaseHas('staff', ['user_id' => $staffUser->id, 'role_id' => $role->id]);

        // Staff user resource reflects the assigned role permissions only.
        $me = $this->actingAs($staffUser, 'sanctum')->getJson('/api/v1/auth/me')->assertOk();
        $this->assertFalse($me->json('data.is_super_admin'));
        $this->assertSame(['view_dashboard'], $me->json('data.permissions'));

        // Update staff details and move to another role.
        $role2 = Role::create(['name' => 'Orders ' . bin2hex(random_bytes(3)), 'guard_name' => 'web']);
        $role2->syncPermissions(['view_all_orders']);
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/staff/' . $staffUser->id, [
                'name' => 'Test Staff 2',
                'email' => $email,
                'phone' => null,
                'role_id' => $role2->id,
            ])
            ->assertOk();

        $staffUser->refresh();
        $this->assertSame('Test Staff 2', $staffUser->name);
        $this->assertTrue($staffUser->hasRole($role2->name));
        $this->assertFalse($staffUser->hasRole($role->name));
        $this->assertDatabaseHas('staff', ['user_id' => $staffUser->id, 'role_id' => $role2->id]);

        // Staff cannot be promoted to Super Admin through update.
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/staff/' . $staffUser->id, [
                'name' => 'Test Staff 2',
                'email' => $email,
                'role_id' => $superId,
            ])
            ->assertStatus(422);
        $this->assertFalse($staffUser->fresh()->hasRole('Super Admin'));

        // Primary admin always keeps the Super Admin role, whatever role_id is sent.
        $tempRole = Role::create(['name' => 'Temp ' . bin2hex(random_bytes(3)), 'guard_name' => 'web']);
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/staff/' . $admin->id, [
                'name' => $admin->name,
                'email' => $admin->email,
                'role_id' => $tempRole->id,
            ])
            ->assertOk();

        $admin->refresh();
        $this->assertTrue($admin->hasRole('Super Admin'));
        $this->assertFalse($admin->hasRole($tempRole->name));
        $this->assertDatabaseHas('staff', ['user_id' => $admin->id, 'role_id' => $superId]);

        // Primary admin cannot be deleted.
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/staff/' . $admin->id)
            ->assertStatus(422);
        $this->assertDatabaseHas('users', ['id' => $admin->id]);

        // Staff delete removes login, staff row and role assignment.
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/staff/' . $staffUser->id)
            ->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $staffUser->id]);
        $this->assertDatabaseMissing('staff', ['user_id' => $staffUser->id]);
    }
}
