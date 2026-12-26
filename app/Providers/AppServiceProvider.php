<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\URL;
use Illuminate\Pagination\Paginator;

class AppServiceProvider extends ServiceProvider
{
  /**
   * Bootstrap any application services.
   *
   * @return void
   */
  public function boot()
  {
      Schema::defaultStringLength(191);
      Paginator::useBootstrap();

      // Apply the SMTP settings saved in Setup & Configurations to the mail config.
      \App\Services\MailConfig::apply();
      // Apply the social login credentials saved in Setup & Configurations.
      \App\Services\SocialConfig::apply();

      $translator = $this->app['translator'];
      $translator->addPath(resource_path('lang'));
      $translator->addJsonPath(resource_path('lang'));

      \Illuminate\Support\Facades\Validator::resolver(function ($translator, $data, $rules, $messages, $attributes) {
          return new \App\Validation\LocalizedValidator($translator, $data, $rules, $messages, $attributes);
      });

      // When HTTPS is forced (or the public APP_URL is https), generate all
      // route/asset URLs as https — otherwise the page loads on https while
      // images/links stay on http (mixed content) behind a reverse proxy.
      // Use config() so this still works after `php artisan config:cache`.
      $forceFlag = strtolower(trim((string) config('app.force_https', 'Off')));
      $forceHttps = in_array($forceFlag, ['on', '1', 'true', 'yes'], true)
          || str_starts_with((string) config('app.url'), 'https://');

      if ($forceHttps) {
          URL::forceScheme('https');
      }

      // Keep route/asset URLs rooted at APP_URL when the app lives in a subdirectory (e.g. /Spare Parts).
      $appUrl = rtrim((string) config('app.url'), '/');
      if ($appUrl !== '') {
          URL::forceRootUrl($appUrl);
      }
  }

  /**
   * Register any application services.
   *
   * @return void
   */
  public function register()
  {
      if (!is_dir($this->app->langPath()) && is_dir(resource_path('lang'))) {
          $this->app->useLangPath(resource_path('lang'));
      }
  }
}
