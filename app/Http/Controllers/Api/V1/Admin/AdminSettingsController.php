<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\Addon;
use App\Models\Blog;
use App\Models\BusinessSetting;
use App\Models\Carrier;
use App\Models\Country;
use App\Models\Coupon;
use App\Models\Currency;
use App\Models\FlashDeal;
use App\Models\Language;
use App\Models\Page;
use App\Models\Subscriber;
use App\Models\Tax;
use App\Models\User;
use App\Services\DatabaseMigrationInspector;
use App\Services\HomepageService;
use Illuminate\Database\Migrations\Migrator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class AdminSettingsController extends Controller
{
    use ApiResponseTrait, ChecksAdminPermissions;

    protected const SETTING_KEY_PERMISSION_GROUPS = [
        // Languages
        'DEFAULT_LANGUAGE' => ['manage_languages', 'language_setup'],
        // Currency
        'system_default_currency' => ['manage_currencies', 'currency_setup'],
        'symbol_format' => ['manage_currencies', 'currency_setup'],
        'decimal_separator' => ['manage_currencies', 'currency_setup'],
        'no_of_decimals' => ['manage_currencies', 'currency_setup'],
        'currency_auto_update' => ['manage_currencies', 'currency_setup'],
        // VAT & Tax
        'vat_percentage' => ['manage_vat_tax', 'vat_&_tax_setup'],
        'tax_included_in_price' => ['manage_vat_tax', 'vat_&_tax_setup'],
        'tax_enabled' => ['manage_vat_tax', 'vat_&_tax_setup'],
        'tax_label' => ['manage_vat_tax', 'vat_&_tax_setup'],
        'tax_bin' => ['manage_vat_tax', 'vat_&_tax_setup'],
        'tax_shipping' => ['manage_vat_tax', 'vat_&_tax_setup'],
        // SMTP
        'mail_driver' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_host' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_port' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_username' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_password' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_encryption' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_from_address' => ['manage_smtp_settings', 'smtp_settings'],
        'mail_from_name' => ['manage_smtp_settings', 'smtp_settings'],
        // Order Configuration
        'minimum_order_amount_check' => ['manage_order_configuration', 'order_configuration'],
        'minimum_order_amount' => ['manage_order_configuration', 'order_configuration'],
        'order_prefix' => ['manage_order_configuration', 'order_configuration'],
        'auto_cancel_unpaid_hours' => ['manage_order_configuration', 'order_configuration'],
        // File System & Cache
        'FILESYSTEM_DRIVER' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'AWS_ACCESS_KEY_ID' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'AWS_SECRET_ACCESS_KEY' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'AWS_DEFAULT_REGION' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'AWS_BUCKET' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'AWS_URL' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'CACHE_DRIVER' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'REDIS_HOST' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'REDIS_PORT' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'REDIS_PASSWORD' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        'SESSION_DRIVER' => ['manage_filesystem_cache', 'file_system_&_cache_configuration'],
        // Social Logins
        'google_login' => ['manage_social_logins', 'social_media_logins'],
        'GOOGLE_CLIENT_ID' => ['manage_social_logins', 'social_media_logins'],
        'GOOGLE_CLIENT_SECRET' => ['manage_social_logins', 'social_media_logins'],
        'facebook_login' => ['manage_social_logins', 'social_media_logins'],
        'FACEBOOK_CLIENT_ID' => ['manage_social_logins', 'social_media_logins'],
        'FACEBOOK_CLIENT_SECRET' => ['manage_social_logins', 'social_media_logins'],
        'twitter_login' => ['manage_social_logins', 'social_media_logins'],
        'TWITTER_CLIENT_ID' => ['manage_social_logins', 'social_media_logins'],
        'TWITTER_CLIENT_SECRET' => ['manage_social_logins', 'social_media_logins'],
        'apple_login' => ['manage_social_logins', 'social_media_logins'],
        'SIGN_IN_WITH_APPLE_LOGIN' => ['manage_social_logins', 'social_media_logins'],
        'SIGN_IN_WITH_APPLE_REDIRECT' => ['manage_social_logins', 'social_media_logins'],
        'SIGN_IN_WITH_APPLE_CLIENT_ID' => ['manage_social_logins', 'social_media_logins'],
        'SIGN_IN_WITH_APPLE_CLIENT_SECRET' => ['manage_social_logins', 'social_media_logins'],
        // Facebook Integrations
        'facebook_chat' => ['manage_facebook_integrations', 'facebook_comment'],
        'FACEBOOK_PAGE_ID' => ['manage_facebook_integrations', 'facebook_comment'],
        'facebook_comment' => ['manage_facebook_integrations', 'facebook_comment'],
        'FACEBOOK_APP_ID' => ['manage_facebook_integrations', 'facebook_comment'],
        'facebook_pixel' => ['manage_facebook_integrations', 'facebook_comment'],
        'FACEBOOK_PIXEL_ID' => ['manage_facebook_integrations', 'facebook_comment'],
        // Google Integrations
        'google_analytics' => ['manage_google_integrations', 'analytics_tools_configuration'],
        'TRACKING_ID' => ['manage_google_integrations', 'analytics_tools_configuration'],
        'google_recaptcha' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'CAPTCHA_KEY' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'RECAPTCHA_SECRET_KEY' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'recaptcha_customer_register' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'recaptcha_customer_login' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'recaptcha_seller_register' => ['manage_google_integrations', 'google_recaptcha_configuration'],
        'google_map' => ['manage_google_integrations', 'google_map_setting'],
        'MAP_API_KEY' => ['manage_google_integrations', 'google_map_setting'],
        'google_firebase' => ['manage_google_integrations', 'google_firebase_setting'],
        'FCM_SERVER_KEY' => ['manage_google_integrations', 'google_firebase_setting'],
        // Payment Method Activation Toggles
        'cash_payment' => ['manage_payment_gateways', 'payment_methods_configurations'],
        'myfatoorah' => ['manage_payment_gateways', 'payment_methods_configurations'],
        'tap_payment' => ['manage_payment_gateways', 'payment_methods_configurations'],
        'stripe_payment' => ['manage_payment_gateways', 'payment_methods_configurations'],
        'paypal_payment' => ['manage_payment_gateways', 'payment_methods_configurations'],
        // Admin Panel Theme & Color Presets
        'admin_accent_color' => ['manage_general_settings', 'manage_website_setup', 'general_settings', 'website_appearance'],
        'admin_sidebar_color' => ['manage_general_settings', 'manage_website_setup', 'general_settings', 'website_appearance'],
        'admin_theme_style' => ['manage_general_settings', 'manage_website_setup', 'general_settings', 'website_appearance'],
        'admin_glass_alpha' => ['manage_general_settings', 'manage_website_setup', 'general_settings', 'website_appearance'],
        'admin_page_bg_color' => ['manage_general_settings', 'manage_website_setup', 'general_settings', 'website_appearance'],
    ];

    protected const ALLOWED_SETTING_KEYS = [
        // General & Branding
        'website_name', 'site_motto', 'contact_phone', 'contact_email', 'contact_address',
        'base_color', 'base_hov_color', 'secondary_base_color', 'meta_title', 'meta_description',
        'frontend_copyright_text', 'vendor_system_activation', 'guest_checkout_activation',
        'coupon_system', 'conversation_system', 'product_query_activation',
        'email_verification', 'pickup_point', 'classified_product', 'shipping_type',
        'cash_payment', 'myfatoorah', 'tap_payment', 'stripe_payment', 'paypal_payment',
        'maintenance_mode', 'default_country_code', 'default_phone_code',
        'facebook_link', 'twitter_link', 'instagram_link', 'youtube_link', 'linkedin_link',
        // Languages & Currency & Tax
        'DEFAULT_LANGUAGE',
        'system_default_currency', 'symbol_format', 'decimal_separator', 'no_of_decimals',
        'vat_percentage', 'tax_included_in_price', 'tax_enabled', 'tax_label', 'tax_bin', 'tax_shipping',
        'currency_auto_update',
        // SMTP Settings
        'mail_driver', 'mail_host', 'mail_port', 'mail_username', 'mail_password',
        'mail_encryption', 'mail_from_address', 'mail_from_name',
        // Order Configuration
        'minimum_order_amount_check', 'minimum_order_amount', 'order_prefix', 'auto_cancel_unpaid_hours',
        // File System & Cache
        'FILESYSTEM_DRIVER', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_DEFAULT_REGION',
        'AWS_BUCKET', 'AWS_URL', 'CACHE_DRIVER', 'REDIS_HOST', 'REDIS_PORT', 'REDIS_PASSWORD', 'SESSION_DRIVER',
        // Social Media Logins
        'google_login', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
        'facebook_login', 'FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET',
        'twitter_login', 'TWITTER_CLIENT_ID', 'TWITTER_CLIENT_SECRET',
        'apple_login', 'SIGN_IN_WITH_APPLE_LOGIN', 'SIGN_IN_WITH_APPLE_REDIRECT',
        'SIGN_IN_WITH_APPLE_CLIENT_ID', 'SIGN_IN_WITH_APPLE_CLIENT_SECRET',
        // Facebook Integrations
        'facebook_chat', 'FACEBOOK_PAGE_ID',
        'facebook_comment', 'FACEBOOK_APP_ID',
        'facebook_pixel', 'FACEBOOK_PIXEL_ID',
        // Google Integrations
        'google_analytics', 'TRACKING_ID',
        'google_recaptcha', 'CAPTCHA_KEY', 'RECAPTCHA_SECRET_KEY',
        'recaptcha_customer_register', 'recaptcha_customer_login', 'recaptcha_seller_register',
        'google_map', 'MAP_API_KEY',
        'google_firebase', 'FCM_SERVER_KEY',
        // Admin Panel Theme & Color Presets
        'admin_accent_color', 'admin_sidebar_color', 'admin_theme_style', 'admin_glass_alpha', 'admin_page_bg_color',
    ];

    protected const SECRET_MASK = '********';

    protected const SECRET_SETTING_KEYS = [
        'mail_password', 'AWS_SECRET_ACCESS_KEY', 'REDIS_PASSWORD',
        'GOOGLE_CLIENT_SECRET', 'FACEBOOK_CLIENT_SECRET', 'TWITTER_CLIENT_SECRET',
        'SIGN_IN_WITH_APPLE_CLIENT_SECRET', 'RECAPTCHA_SECRET_KEY', 'FCM_SERVER_KEY',
        'MAP_API_KEY',
    ];

    public function revealSecret(Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can reveal secrets.');

        $validated = $request->validate([
            'key' => ['required', 'string', 'max:120'],
        ]);

        $key = $validated['key'];
        if (!in_array($key, self::SECRET_SETTING_KEYS, true)) {
            return $this->errorResponse('Requested key is not a revealable secret.', 422);
        }

        $envDefaults = $this->activeEnvSettings();
        $row = BusinessSetting::where('type', $key)->first();
        $value = $row && trim((string) $row->value) !== ''
            ? (string) $row->value
            : (string) ($envDefaults[$key] ?? '');

        try {
            if (\Illuminate\Support\Facades\Schema::hasTable('module_logs')) {
                \Illuminate\Support\Facades\DB::table('module_logs')->insert([
                    'module_key' => 'system',
                    'action' => 'secret_revealed',
                    'user_id' => $request->user()?->id,
                    'user_name' => $request->user()?->name,
                    'details' => json_encode(['key' => $key]),
                    'created_at' => now(),
                ]);
            }
        } catch (\Throwable $e) {
            // Best-effort audit logging
        }

        return $this->successResponse([
            'key' => $key,
            'value' => $value,
        ], 'Secret revealed.');
    }

    protected const ENV_SETTING_KEYS = [
        'FILESYSTEM_DRIVER', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_DEFAULT_REGION',
        'AWS_BUCKET', 'AWS_URL', 'CACHE_DRIVER', 'REDIS_HOST', 'REDIS_PORT', 'REDIS_PASSWORD', 'SESSION_DRIVER',
    ];

    protected function settingGroupPermissionsForKey(string $key): array
    {
        return self::SETTING_KEY_PERMISSION_GROUPS[$key] ?? ['manage_general_settings', 'general_settings', 'business_settings'];
    }

    protected function userHasAnyPermission(?User $user, array $permissions): bool
    {
        if (!$user || !empty($user->banned)) {
            return false;
        }
        if ($user->user_type === 'admin' || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin'))) {
            return true;
        }

        foreach ($permissions as $perm) {
            if ($user->can($perm)) {
                return true;
            }
        }

        return false;
    }

    public function settings(Request $request)
    {
        $user = $request->user();
        $isFullAccess = $user && empty($user->banned)
            && ($user->user_type === 'admin' || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin')));

        $permittedKeys = $isFullAccess
            ? self::ALLOWED_SETTING_KEYS
            : array_values(array_filter(
                self::ALLOWED_SETTING_KEYS,
                fn (string $key) => $this->userHasAnyPermission($user, $this->settingGroupPermissionsForKey($key))
            ));

        $values = empty($permittedKeys)
            ? []
            : BusinessSetting::whereIn('type', $permittedKeys)->pluck('value', 'type')->all();

        // File system, cache, session and Redis values are read from the environment by Laravel.
        // Only merge active env values for keys the authenticated user is authorized to view.
        $permittedKeySet = array_flip($permittedKeys);
        foreach ($this->activeEnvSettings() as $envKey => $envVal) {
            if (isset($permittedKeySet[$envKey])) {
                $values[$envKey] = $envVal;
            }
        }

        foreach (self::SECRET_SETTING_KEYS as $secretKey) {
            if (isset($values[$secretKey]) && trim((string) $values[$secretKey]) !== '') {
                $values[$secretKey] = self::SECRET_MASK;
            }
        }

        $canGeneral = $this->userHasAnyPermission($user, ['manage_general_settings', 'general_settings', 'business_settings']);
        $canCurrencies = $canGeneral || $this->userHasAnyPermission($user, ['manage_currencies', 'currency_setup']);
        $canLanguages = $canGeneral || $this->userHasAnyPermission($user, ['manage_languages', 'language_setup']);
        $canTaxes = $canGeneral || $this->userHasAnyPermission($user, ['manage_vat_tax', 'vat_&_tax_setup']);
        $canAddons = $canGeneral || $this->userHasAnyPermission($user, ['manage_addons', 'manage_modules']);
        $canSystem = $canGeneral || $this->userHasAnyPermission($user, ['manage_filesystem_cache', 'file_system_&_cache_configuration']);

        $taxUsage = [];
        if ($canTaxes) {
            try {
                if (\Illuminate\Support\Facades\Schema::hasTable('product_taxes')) {
                    $taxUsage = DB::table('product_taxes')
                        ->select('tax_id', DB::raw('COUNT(DISTINCT product_id) as products'))
                        ->groupBy('tax_id')
                        ->pluck('products', 'tax_id')
                        ->all();
                }
            } catch (\Throwable $e) {
                $taxUsage = [];
            }
        }

        return $this->successResponse([
            'settings' => $values,
            'tax_usage' => $taxUsage,
            'currency_rate_last_updated' => $canCurrencies ? get_setting('currency_rate_last_updated', '') : '',
            'currencies' => $canCurrencies ? Currency::orderBy('code')->get() : [],
            'languages' => $canLanguages ? Language::orderBy('name')->get() : [],
            'taxes' => $canTaxes ? Tax::orderBy('id')->get() : [],
            'addons' => $canAddons ? Addon::all() : [],
            'system' => $canSystem ? [
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'cache_driver' => config('cache.default'),
                'filesystem_driver' => config('filesystems.default'),
                'mail_mailer' => config('mail.default'),
                'app_url' => config('app.url'),
            ] : null,
        ]);
    }

    public function updateSettings(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
        ]);

        \Illuminate\Support\Facades\Validator::make($validated['settings'], [
            'FILESYSTEM_DRIVER' => ['sometimes', 'string', 'in:local,s3'],
            'CACHE_DRIVER' => ['sometimes', 'string', 'in:file,redis'],
            'SESSION_DRIVER' => ['sometimes', 'string', 'in:file,redis,database'],
            'REDIS_PORT' => ['sometimes', 'nullable', 'numeric', 'min:1', 'max:65535'],
            'admin_accent_color' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'admin_sidebar_color' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'admin_theme_style' => ['sometimes', 'string', 'in:light,solid,glass,night'],
            'admin_glass_alpha' => ['sometimes', 'numeric', 'min:0.28', 'max:0.92'],
            'admin_page_bg_color' => ['sometimes', 'nullable', 'string', 'regex:/^$|^#[0-9A-Fa-f]{6}$/'],
        ])->validate();

        $invalidKeys = array_values(array_diff(array_keys($validated['settings']), self::ALLOWED_SETTING_KEYS));
        if (!empty($invalidKeys)) {
            return $this->errorResponse(
                translate('Unsupported setting keys: ') . implode(', ', $invalidKeys),
                422
            );
        }

        // Enforce per-setting-group permission atomically before saving any key
        foreach (array_keys($validated['settings']) as $key) {
            $requiredPerms = $this->settingGroupPermissionsForKey($key);
            if ($denied = $this->denyIfCannot($request, $requiredPerms)) {
                return $denied;
            }
        }

        if (array_key_exists('DEFAULT_LANGUAGE', $validated['settings'])) {
            $defaultLanguage = \App\Services\Localization::normalize($validated['settings']['DEFAULT_LANGUAGE']);
            if (!Language::where('code', $defaultLanguage)->where('status', 1)->exists()) {
                return $this->errorResponse(translate('The default language must be an active language.'), 422);
            }
            $validated['settings']['DEFAULT_LANGUAGE'] = $defaultLanguage;
        }

        $envUpdates = [];
        foreach ($validated['settings'] as $key => $val) {
            // Masked or blank secret values keep the stored secret unchanged.
            if (in_array($key, self::SECRET_SETTING_KEYS, true)) {
                $incoming = trim((string) (is_bool($val) ? ($val ? '1' : '0') : $val));
                if ($incoming === '' || $incoming === self::SECRET_MASK) {
                    continue;
                }
            }
            $value = is_bool($val) ? ($val ? '1' : '0') : (string) $val;
            BusinessSetting::updateOrCreate(
                ['type' => $key],
                ['value' => $value]
            );
            if (in_array($key, self::ENV_SETTING_KEYS, true)) {
                $envUpdates[$key] = $value;
            }
        }

        // Laravel reads these values from .env, so the file must change for the settings to apply.
        if (!empty($envUpdates) && env('DEMO_MODE') != 'On') {
            foreach ($envUpdates as $key => $value) {
                $this->writeEnvSetting($key, $value);
                if ($key === 'CACHE_DRIVER') {
                    // Laravel 11+ reads CACHE_STORE; keep both keys in sync.
                    $this->writeEnvSetting('CACHE_STORE', $value);
                }
            }
            Artisan::call('config:clear');
        }

        \App\Services\Localization::clearCache();
        Cache::forget('business_settings');
        Cache::forget('addons');
        Cache::forget('api_v1_bootstrap_languages');
        Cache::forget('api_v1_bootstrap_currencies_v2');
        \App\Services\MailConfig::apply();
        \App\Services\SocialConfig::apply();
        HomepageService::clearCache();

        return $this->successResponse(null, translate('Settings saved successfully.'));
    }

    private function activeEnvSettings(): array
    {
        return [
            'FILESYSTEM_DRIVER' => (string) config('filesystems.default', 'local'),
            'AWS_ACCESS_KEY_ID' => (string) config('filesystems.disks.s3.key', ''),
            'AWS_SECRET_ACCESS_KEY' => (string) config('filesystems.disks.s3.secret', ''),
            'AWS_DEFAULT_REGION' => (string) config('filesystems.disks.s3.region', ''),
            'AWS_BUCKET' => (string) config('filesystems.disks.s3.bucket', ''),
            'AWS_URL' => (string) config('filesystems.disks.s3.url', ''),
            'CACHE_DRIVER' => (string) config('cache.default', 'file'),
            'SESSION_DRIVER' => (string) config('session.driver', 'file'),
            'REDIS_HOST' => (string) config('database.redis.default.host', ''),
            'REDIS_PORT' => (string) config('database.redis.default.port', ''),
            'REDIS_PASSWORD' => (string) (config('database.redis.default.password') ?? ''),
        ];
    }

    private function writeEnvSetting(string $key, string $value): void
    {
        $path = base_path('.env');
        if (!is_file($path) || !is_writable($path)) {
            return;
        }

        $contents = (string) file_get_contents($path);
        $escaped = str_replace(["\\", '"'], ["\\\\", "\\\""], trim($value));
        $line = $key . '="' . $escaped . '"';
        $pattern = '/^' . preg_quote($key, '/') . '=.*$/m';

        if (preg_match($pattern, $contents)) {
            $contents = (string) preg_replace_callback($pattern, static fn () => $line, $contents, 1);
        } else {
            $contents = rtrim($contents, "\r\n") . PHP_EOL . $line . PHP_EOL;
        }

        file_put_contents($path, $contents);
    }

    public function marketing()
    {
        return $this->successResponse([
            'flash_deals' => FlashDeal::latest()->get(),
            'coupons' => Coupon::latest()->get(),
            'subscribers' => Subscriber::latest()->limit(100)->get(),
            'blogs' => Blog::with('category')->latest()->limit(50)->get(),
            'pages' => Page::orderBy('id')->get(['id', 'title', 'slug', 'type', 'updated_at']),
        ]);
    }

    public function storePage(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255'],
            'content' => ['nullable', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
        ]);

        $page = new Page();
        $page->type = 'custom_page';
        $page->title = $validated['title'];
        $page->slug = $validated['slug'] ? Str::slug($validated['slug']) : Str::slug($validated['title']);
        $page->content = \App\Services\CmsHtmlSanitizer::clean($validated['content'] ?? '');
        $page->meta_title = $validated['meta_title'] ?? $validated['title'];
        $page->meta_description = $validated['meta_description'] ?? '';
        $page->save();

        return $this->successResponse($page, translate('Page created.'), 201);
    }

    public function shipping()
    {
        return $this->successResponse([
            'shipping_type' => get_setting('shipping_type', 'product_wise_shipping'),
            'countries' => Country::orderByDesc('status')->orderBy('name')->limit(60)->get(['id', 'code', 'name', 'status']),
            'carriers' => Carrier::orderBy('name')->get(),
        ]);
    }

    public const ACTIVE_PERMISSIONS = [
        // Dashboard
        'view_dashboard',
        // Orders & Fulfillment
        'view_all_orders',
        'view_inhouse_orders',
        'view_seller_orders',
        'update_order_status',
        'delete_orders',
        'manage_refunds',
        // Catalog & Products
        'view_products',
        'add_new_product',
        'edit_products',
        'delete_products',
        'manage_wholesale_products',
        'view_stock',
        'adjust_stock',
        'manage_categories',
        'manage_category_discounts',
        'manage_brands',
        'manage_attributes',
        'manage_product_reviews',
        'bulk_import_export_products',
        'manage_meta_catalog',
        // Customers, B2B & Support
        'view_customers',
        'manage_customers',
        'manage_b2b_accounts',
        'manage_rfq_requests',
        'manage_support_tickets',
        'manage_product_conversations',
        'manage_product_queries',
        // Sellers & Vendors
        'view_sellers',
        'approve_sellers',
        'manage_seller_payouts',
        'manage_seller_commissions',
        'manage_seller_verification',
        // Marketing & Content
        'manage_flash_deals',
        'manage_coupons',
        'manage_subscribers',
        'manage_affiliate',
        'manage_club_points',
        'manage_blogs',
        // Reports & Analytics
        'view_earning_reports',
        'view_sales_reports',
        'view_stock_reports',
        'view_analytics_reports',
        // Setup & Configurations
        'manage_languages',
        'manage_currencies',
        'manage_vat_tax',
        'manage_smtp_settings',
        'manage_order_configuration',
        'manage_filesystem_cache',
        'manage_social_logins',
        'manage_facebook_integrations',
        'manage_google_integrations',
        'manage_general_settings',
        'manage_payment_gateways',
        'manage_shipping',
        'manage_website_setup',
        'manage_media_library',
        'manage_addons',
        'manage_ai_tools',
        // Staff & Access Control
        'view_staff',
        'manage_staff',
        'manage_roles_permissions',
    ];

    public function rolesAndStaff()
    {
        $activeSet = array_flip(self::ACTIVE_PERMISSIONS);

        $roles = Role::with('permissions')
            ->orderBy('id')
            ->get()
            ->sortBy(fn ($r) => strtolower(trim($r->name)) === 'super admin' ? 0 : 1)
            ->values()
            ->map(function ($r) use ($activeSet) {
                $isSuperAdmin = strtolower(trim($r->name)) === 'super admin';

                return [
                    'id' => $r->id,
                    'name' => $r->name,
                    'is_super_admin' => $isSuperAdmin,
                    // Super Admin always has every permission, whatever is stored in the pivot table.
                    'permissions' => $isSuperAdmin
                        ? self::ACTIVE_PERMISSIONS
                        : $r->permissions
                            ->pluck('name')
                            ->filter(fn ($name) => isset($activeSet[$name]))
                            ->values()
                            ->all(),
                ];
            });

        return $this->successResponse([
            'roles' => $roles,
            'permissions' => self::ACTIVE_PERMISSIONS,
            'staff' => User::with('roles')->whereIn('user_type', ['admin', 'staff'])->get()->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone,
                'user_type' => $u->user_type,
                'roles' => $u->getRoleNames()->values(),
            ]),
        ]);
    }

    public function clearCache()
    {
        $cachePath = storage_path('framework/cache/data');
        $usesFileCache = config('cache.default', 'file') === 'file';
        $before = $usesFileCache ? $this->cacheDirectorySize($cachePath) : null;

        Artisan::call('cache:clear');
        HomepageService::clearCache();

        if ($usesFileCache) {
            clearstatcache(true, $cachePath);
        }
        $after = $usesFileCache ? $this->cacheDirectorySize($cachePath) : null;
        $freedBytes = $before !== null && $after !== null ? max(0, $before - $after) : null;

        return $this->successResponse(
            ['freed_bytes' => $freedBytes],
            translate('Application cache cleared successfully.')
        );
    }

    private function cacheDirectorySize(string $path): int
    {
        if (!is_dir($path)) {
            return 0;
        }

        $bytes = 0;
        try {
            $files = new \RecursiveIteratorIterator(
                new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS)
            );
            foreach ($files as $file) {
                if ($file->isFile()) {
                    $bytes += $file->getSize();
                }
            }
        } catch (\Throwable) {
            return 0;
        }

        return $bytes;
    }

    public function migrationStatus(Request $request, Migrator $migrator, DatabaseMigrationInspector $inspector)
    {
        if ($request->user()?->user_type !== 'admin') {
            return $this->errorResponse(translate('Database migration controls are restricted to administrators.'), 403);
        }

        if (!$migrator->repositoryExists()) {
            return $this->errorResponse(translate('Migration table not found.'), 503);
        }

        return $this->successResponse($inspector->inspect($migrator));
    }

    public function runMigrations(Request $request, Migrator $migrator, DatabaseMigrationInspector $inspector)
    {
        if ($request->user()?->user_type !== 'admin') {
            return $this->errorResponse(translate('Database migration controls are restricted to administrators.'), 403);
        }

        $validated = $request->validate([
            'migrations' => ['required', 'array', 'min:1', 'max:500'],
            'migrations.*' => ['required', 'string', 'distinct', 'regex:/^\\d{4}_\\d{2}_\\d{2}_[A-Za-z0-9_]+$/'],
            'reconcile_existing' => ['sometimes', 'boolean'],
        ]);
        $selected = array_values($validated['migrations']);
        $reconcileExisting = (bool) ($validated['reconcile_existing'] ?? false);
        $files = $inspector->migrationFiles($migrator);
        $unknown = array_values(array_diff($selected, array_keys($files)));

        if ($unknown) {
            return $this->errorResponse(translate('One or more selected migrations are not available.'), 422);
        }

        $lock = Cache::lock('admin:database-migrations', 600);
        if (!$lock->get()) {
            return $this->errorResponse(translate('Another migration is already running. Refresh the list and try again.'), 409);
        }

        try {
            if (!$migrator->repositoryExists()) {
                return $this->errorResponse(translate('Migration table not found.'), 503);
            }

            $inspected = $inspector->inspect($migrator);
            $pending = array_values(array_filter($inspected['migrations'], fn ($migration) => $migration['status'] === 'pending'));
            $pendingNames = array_column($pending, 'name');

            // Run only the next migrations in order; do not allow dependency-skipping.
            if (array_slice($pendingNames, 0, count($selected)) !== $selected) {
                return $this->errorResponse(translate('Select pending migrations in order, starting with the first pending migration.'), 422);
            }

            $byName = [];
            foreach ($pending as $migration) {
                $byName[$migration['name']] = $migration;
            }
            $existingSelected = [];
            foreach ($selected as $name) {
                if (($byName[$name]['schema_state'] ?? null) === 'complete') {
                    $existingSelected[] = $name;
                }
            }

            if ($existingSelected !== [] && !$reconcileExisting) {
                return $this->errorResponse(translate('Some selected migrations already exist in the database. Refresh the page to review and record them safely.'), 422);
            }

            $toRun = [];
            $recorded = [];
            $ranNow = [];
            set_time_limit(300);
            $migrator->usingConnection(config('database.default'), function () use ($selected, $byName, $files, $migrator, $inspector, &$toRun, &$recorded, &$ranNow) {
                foreach ($selected as $name) {
                    $meta = $byName[$name];
                    $state = $meta['schema_state'] ?? 'unknown';
                    if ($state === 'complete') {
                        // Schema is already present. Only the migration history entry is missing.
                        $recorded[] = $name;
                        continue;
                    }
                    if ($state === 'partial') {
                        // A partly applied alter migration: add only the missing columns safely.
                        $inspector->repairMissingColumns($meta);
                        $recorded[] = $name;
                        continue;
                    }
                    $toRun[] = $name;
                    $migrator->run([$files[$name]]);
                }

                if ($recorded !== []) {
                    $batch = $migrator->getRepository()->getNextBatchNumber();
                    foreach ($recorded as $name) {
                        $migrator->getRepository()->log($name, $batch);
                    }
                }
                $completed = array_flip($migrator->getRepository()->getRan());
                $ranNow = array_values(array_filter($toRun, fn ($name) => isset($completed[$name])));
            });

            $message = $recorded !== [] && $ranNow === []
                ? translate('Existing database schemas were recorded as migrated.')
                : ($recorded !== []
                    ? translate('Selected migrations ran and existing schemas were recorded as migrated.')
                    : translate('Selected migrations completed.'));

            return $this->successResponse([
                'ran' => $ranNow,
                'recorded' => $recorded,
            ], $message);
        } catch (\Throwable $exception) {
            Log::error('Admin database migration failed.', [
                'user_id' => $request->user()?->id,
                'migrations' => $selected,
                'exception' => $exception,
            ]);

            return $this->errorResponse(translate('Migration execution failed. Some changes may have applied. Check the server logs before retrying.'), 500);
        } finally {
            $lock->release();
        }
    }

    public function testSmtp(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        try {
            \App\Services\MailConfig::apply();
            \Illuminate\Support\Facades\Mail::raw(
                \App\Services\BackendMessages::translate('This is a test email from MarketHub Admin SMTP Configuration.'),
                function ($message) use ($validated) {
                    $message->to($validated['email'])
                        ->subject(\App\Services\BackendMessages::translate('MarketHub SMTP Test Email'));
                }
            );

            return $this->successResponse(null, translate('Test email sent successfully to ') . $validated['email']);
        } catch (\Throwable $e) {
            return $this->errorResponse(translate('SMTP test failed: ') . $e->getMessage(), 422);
        }
    }

    public function updateCurrency(Request $request, int $id)
    {
        $currency = Currency::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'symbol' => ['required', 'string', 'max:20'],
            'code' => ['required', 'string', 'max:10'],
            'exchange_rate' => ['required', 'numeric', 'min:0.0001'],
        ]);

        $currency->update($validated);
        Cache::forget('api_v1_bootstrap_currencies_v2');

        return $this->successResponse($currency, translate('Currency updated successfully.'));
    }

    public function updateTax(Request $request, int $id)
    {
        $tax = Tax::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'tax' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'tax_type' => ['nullable', 'in:percent,flat'],
        ]);

        $tax->update($validated);

        return $this->successResponse($tax, translate('Tax updated successfully.'));
    }

    public function updateLanguage(Request $request, int $id)
    {
        $language = Language::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'code' => ['sometimes', 'string', 'max:10'],
            'app_lang_code' => ['nullable', 'string', 'max:15'],
            'rtl' => ['sometimes', 'boolean'],
        ]);

        if (in_array($language->code, \App\Services\Localization::CORE, true)) {
            return $this->errorResponse(translate('Core system languages cannot be edited.'), 422);
        }

        $oldCode = $language->code;
        if (isset($validated['code'])) {
            $validated['code'] = \App\Services\Localization::normalize($validated['code']);
            if ($validated['code'] === '') {
                return $this->errorResponse(translate('Enter a valid language code.'), 422);
            }
            if (in_array($validated['code'], \App\Services\Localization::CORE, true)) {
                return $this->errorResponse(translate('This language code is reserved for a core system language.'), 422);
            }
        }
        if (isset($validated['code']) && Language::where('code', $validated['code'])->where('id', '!=', $language->id)->exists()) {
            return $this->errorResponse(translate('A language with this code already exists.'), 422);
        }

        $language->fill($validated);
        $language->save();
        if (isset($validated['code']) && $validated['code'] !== $oldCode) {
            \App\Services\Localization::renameLanguageKey($oldCode, $validated['code']);
        }
        \App\Services\Localization::clearCache();

        return $this->successResponse($language, translate('Language updated successfully.'));
    }

    public function deleteLanguage(int $id)
    {
        $language = Language::findOrFail($id);
        $defaultCode = \App\Services\Localization::defaultLanguage();

        if ($language->code === $defaultCode || in_array($language->code, \App\Services\Localization::CORE, true)) {
            return $this->errorResponse(translate('Default or core system languages cannot be deleted.'), 422);
        }

        $language->delete();
        \App\Services\Localization::clearCache();

        return $this->successResponse(null, translate('Language deleted successfully.'));
    }
}
