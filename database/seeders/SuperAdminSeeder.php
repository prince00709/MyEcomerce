<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

class SuperAdminSeeder extends Seeder
{
    public function run(): void
    {
        $email = strtolower(trim((string) env('SUPER_ADMIN_EMAIL', 'admin@gmail.com')));
        $password = (string) env('SUPER_ADMIN_PASSWORD', '12345678');
        $name = (string) env('SUPER_ADMIN_NAME', 'Super Admin');

        $role = Role::firstOrCreate([
            'name' => 'Super Admin',
            'guard_name' => 'web',
        ]);

        $user = User::whereRaw('LOWER(email) = ?', [$email])->first();

        if (!$user) {
            $user = new User();
            $user->name = $name;
            $user->email = $email;
        }

        $user->user_type = 'admin';
        $user->password = Hash::make($password);
        $user->banned = 0;
        $user->email_verified_at = $user->email_verified_at ?? now();
        $user->save();

        $user->syncRoles([$role->name]);
    }
}
