<?php

namespace App\Providers;

use Illuminate\Support\Facades\Gate;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
  /**
   * The policy mappings for the application.
   *
   * @var array
   */
  protected $policies = [
    // 'App\Model' => 'App\Policies\ModelPolicy',
  ];

  /**
   * Register authorization callbacks early so the banned-user check and scoped
   * admin bypass run before Spatie Permission's Gate::before callback.
   */
  public function register()
  {
    parent::register();

    $this->app->resolving(\Illuminate\Contracts\Auth\Access\Gate::class, function ($gate) {
      $gate->before(function ($user, string $ability, array $arguments = []) {
        if (!empty($user->banned)) {
          return false;
        }

        // Never bypass parameterized resource / Eloquent model policies.
        if (!empty($arguments)) {
          return null;
        }

        $isPrivilegedAdmin = ($user->user_type ?? null) === 'admin'
          || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin'));
        if (!$isPrivilegedAdmin) {
          return null;
        }

        if (in_array($ability, \App\Http\Controllers\Api\V1\Admin\AdminSettingsController::ACTIVE_PERMISSIONS, true)) {
          return true;
        }

        try {
          $registrar = app(\Spatie\Permission\PermissionRegistrar::class);
          if ($registrar->getPermissions(['name' => $ability])->isNotEmpty()) {
            return true;
          }
        } catch (\Throwable) {
          return null;
        }

        return null;
      });
    });
  }

  /**
   * Register any authentication / authorization services.
   *
   * @return void
   */
  public function boot()
  {
    $this->registerPolicies();
  }
}
